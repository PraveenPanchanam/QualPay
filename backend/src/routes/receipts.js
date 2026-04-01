const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');
const { getAnthropicApiKey } = require('../utils/getApiKey');

// Multer setup for file uploads
const storage = multer.diskStorage({
  destination: '/app/receipts',
  filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname),
});
const upload = multer({ storage, limits: { fileSize: 10 * 1024 * 1024 } });

// Simple keyword-to-category mapping
function guessCategory(itemName) {
  const name = itemName.toLowerCase();

  const categoryKeywords = {
    meats: ['meat', 'chicken', 'fish', 'beef', 'pork', 'lamb', 'shrimp', 'prawn', 'salmon', 'tuna', 'turkey', 'sausage', 'bacon', 'steak', 'goat', 'mutton', 'wings', 'thigh', 'breast', 'drumstick', 'tilapia', 'crab', 'lobster'],
    produce: ['tomato', 'onion', 'potato', 'lettuce', 'carrot', 'pepper', 'cucumber', 'garlic', 'ginger', 'cilantro', 'parsley', 'spinach', 'cabbage', 'broccoli', 'celery', 'corn', 'bean', 'pea', 'lemon', 'lime', 'orange', 'apple', 'banana', 'avocado', 'mango', 'jalapen', 'chili', 'okra', 'eggplant', 'squash', 'zucchini', 'mushroom', 'radish', 'beet', 'turnip', 'kale', 'herb'],
    dry_goods: ['rice', 'flour', 'dal', 'lentil', 'sugar', 'salt', 'pasta', 'noodle', 'bread', 'tortilla', 'cereal', 'oat', 'grain', 'bean', 'chickpea', 'spice', 'cumin', 'turmeric', 'paprika', 'cinnamon', 'masala', 'powder', 'seasoning'],
    dairy: ['milk', 'cheese', 'butter', 'cream', 'yogurt', 'curd', 'paneer', 'ghee', 'egg', 'whip'],
    beverages: ['water', 'juice', 'soda', 'coffee', 'tea', 'drink', 'cola', 'sprite', 'beer', 'wine'],
    oils: ['oil', 'olive', 'vegetable oil', 'canola', 'coconut oil', 'vinegar', 'sauce', 'ketchup', 'mayo', 'mustard', 'dressing', 'soy sauce'],
    frozen: ['frozen', 'ice cream', 'ice'],
    paper_goods: ['napkin', 'towel', 'tissue', 'paper', 'wrap', 'foil', 'bag', 'container', 'cup', 'plate', 'straw', 'glove'],
    cleaning: ['soap', 'detergent', 'cleaner', 'bleach', 'sanitizer', 'sponge', 'mop', 'broom', 'trash'],
  };

  for (const [category, keywords] of Object.entries(categoryKeywords)) {
    for (const keyword of keywords) {
      if (name.includes(keyword)) {
        return category;
      }
    }
  }

  return 'other';
}

// Detect media type from buffer or filename
function detectMediaType(buffer, filename) {
  if (buffer && buffer.length >= 4) {
    // Check magic bytes
    if (buffer[0] === 0xFF && buffer[1] === 0xD8) return 'image/jpeg';
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'image/png';
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) return 'image/webp';
  }

  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    const extMap = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
    };
    if (extMap[ext]) return extMap[ext];
  }

  return 'image/jpeg'; // default
}

// POST /api/receipts/scan — accept receipt image and return structured extraction
router.post('/scan', upload.single('image'), async (req, res) => {
  try {
    // Get API key from tenant settings or env var
    const apiKey = await getAnthropicApiKey();
    if (!apiKey) {
      return res.status(503).json({
        error: 'Anthropic API key not configured. Go to Inventory Settings to add your API key.',
      });
    }

    let base64Data = null;
    let mediaType = 'image/jpeg';
    let receiptImageUrl = null;

    // Method a) File upload via multer
    if (req.file) {
      const filePath = req.file.path;
      const fileBuffer = fs.readFileSync(filePath);
      base64Data = fileBuffer.toString('base64');
      mediaType = detectMediaType(fileBuffer, req.file.originalname);
      receiptImageUrl = `/receipts/${req.file.filename}`;
    }
    // Method b) URL
    else if (req.body.url) {
      let imageUrl = req.body.url;

      // Google Drive URL conversion
      const driveMatch = imageUrl.match(/drive\.google\.com\/(?:file\/d\/|open\?id=)([a-zA-Z0-9_-]+)/);
      if (driveMatch) {
        const fileId = driveMatch[1];
        imageUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
      }

      // Fetch the image
      const response = await fetch(imageUrl);
      if (!response.ok) {
        return res.status(400).json({ error: `Failed to fetch image from URL: ${response.statusText}` });
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      base64Data = buffer.toString('base64');
      mediaType = detectMediaType(buffer, imageUrl);

      // Save to disk
      const filename = Date.now() + '-url-download' + (mediaType === 'image/png' ? '.png' : '.jpg');
      const savePath = path.join('/app/receipts', filename);
      fs.writeFileSync(savePath, buffer);
      receiptImageUrl = `/receipts/${filename}`;
    }
    // Method c) Base64 image data
    else if (req.body.imageData) {
      base64Data = req.body.imageData;
      // Strip data URI prefix if present
      if (base64Data.includes(',')) {
        const parts = base64Data.split(',');
        const header = parts[0];
        base64Data = parts[1];
        // Extract media type from data URI
        const typeMatch = header.match(/data:([^;]+)/);
        if (typeMatch) {
          mediaType = typeMatch[1];
        }
      }

      // Save to disk
      const ext = mediaType === 'image/png' ? '.png' : '.jpg';
      const filename = Date.now() + '-base64' + ext;
      const savePath = path.join('/app/receipts', filename);
      fs.writeFileSync(savePath, Buffer.from(base64Data, 'base64'));
      receiptImageUrl = `/receipts/${filename}`;
    } else {
      return res.status(400).json({
        error: 'No image provided. Upload a file, provide a URL, or send base64 imageData.',
      });
    }

    // Call Claude Vision
    const Anthropic = require('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey });

    const visionResponse = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      messages: [{
        role: 'user',
        content: [
          {
            type: 'image',
            source: {
              type: 'base64',
              media_type: mediaType,
              data: base64Data,
            },
          },
          {
            type: 'text',
            text: 'Extract all information from this receipt. Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure: { "vendor": "store name", "date": "YYYY-MM-DD", "items": [{ "name": "item name", "quantity": 1, "unit": "each", "unitPrice": 0.00, "totalPrice": 0.00 }], "subtotal": 0.00, "tax": 0.00, "total": 0.00, "paymentMethod": "cash or card or null" }. If you cannot determine a value, use null. For quantity, default to 1. For unit, guess from context (lb, kg, each, oz, etc).',
          },
        ],
      }],
    });

    // Parse Claude response
    let responseText = visionResponse.content[0].text;

    // Strip markdown code blocks if present
    responseText = responseText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();

    let extracted;
    try {
      extracted = JSON.parse(responseText);
    } catch (parseError) {
      console.error('Failed to parse Claude response:', responseText);
      return res.status(422).json({
        error: 'Failed to parse receipt data from image',
        rawResponse: responseText,
      });
    }

    // Auto-match vendor
    let vendorResult = { id: null, name: extracted.vendor, isNew: false };
    if (extracted.vendor) {
      const existingVendor = await Vendor.findOne({
        where: {
          name: { [Op.iLike]: `%${extracted.vendor}%` },
        },
      });

      if (existingVendor) {
        vendorResult = { id: existingVendor.id, name: existingVendor.name, isNew: false };
      } else {
        const newVendor = await Vendor.create({
          name: extracted.vendor,
          type: 'one-off',
          tenantId: 1,
        });
        vendorResult = { id: newVendor.id, name: newVendor.name, isNew: true };
      }
    }

    // Auto-match items
    const matchedItems = [];
    if (extracted.items && Array.isArray(extracted.items)) {
      for (const item of extracted.items) {
        let catalogResult = { id: null, isNew: false };

        if (item.name) {
          const existingItem = await ItemCatalog.findOne({
            where: {
              name: { [Op.iLike]: `%${item.name}%` },
            },
          });

          if (existingItem) {
            catalogResult = { id: existingItem.id, isNew: false };
          } else {
            const category = guessCategory(item.name);
            const newItem = await ItemCatalog.create({
              name: item.name,
              category,
              defaultUnit: item.unit || 'each',
              isNew: true,
              tenantId: 1,
            });
            catalogResult = { id: newItem.id, isNew: true };
          }
        }

        matchedItems.push({
          name: item.name,
          quantity: item.quantity || 1,
          unit: item.unit || 'each',
          unitPrice: item.unitPrice || 0,
          totalPrice: item.totalPrice || 0,
          catalogItem: catalogResult,
        });
      }
    }

    // Return structured response
    res.json({
      vendor: vendorResult,
      date: extracted.date || null,
      items: matchedItems,
      subtotal: extracted.subtotal || 0,
      tax: extracted.tax || 0,
      total: extracted.total || 0,
      paymentMethod: extracted.paymentMethod || null,
      receiptImageUrl,
    });
  } catch (error) {
    console.error('Error scanning receipt:', error);
    res.status(500).json({ error: 'Failed to scan receipt' });
  }
});

module.exports = router;
