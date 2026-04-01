const { Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');
const { getAnthropicApiKey } = require('./getApiKey');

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

/**
 * Scan a receipt image using Claude Vision, then auto-match vendor and items.
 * @param {string} base64Data - Base64 encoded image data
 * @param {string} mediaType - MIME type of the image (e.g. 'image/jpeg')
 * @param {string} receiptImageUrl - URL path where the receipt image is saved
 * @returns {object} Structured receipt data with vendor/item matches
 */
async function scanReceiptImage(base64Data, mediaType, receiptImageUrl) {
  // Get API key
  const apiKey = await getAnthropicApiKey();
  if (!apiKey) {
    throw new Error('Anthropic API key not configured. Go to Inventory Settings to add your API key.');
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
    const err = new Error('Failed to parse receipt data from image');
    err.rawResponse = responseText;
    err.statusCode = 422;
    throw err;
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

  return {
    vendor: vendorResult,
    date: extracted.date || null,
    items: matchedItems,
    subtotal: extracted.subtotal || 0,
    tax: extracted.tax || 0,
    total: extracted.total || 0,
    paymentMethod: extracted.paymentMethod || null,
    receiptImageUrl,
  };
}

module.exports = { scanReceiptImage, guessCategory };
