const { Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');
const { getAnthropicApiKey } = require('./getApiKey');
const { categorizeItems } = require('./categorize');
const { findMatchingItem } = require('./deduplicateItems');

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

  // Build the content block based on media type
  const promptText = `Extract ALL information from this receipt/invoice. Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "vendor": "store/vendor name",
  "date": "YYYY-MM-DD",
  "items": [{
    "name": "short item name (e.g. Basmati Rice)",
    "description": "full description as printed on receipt (e.g. TILDA BASMATI RICE 10LB BAG)",
    "brand": "brand name if visible (e.g. Tilda)",
    "upc": "UPC/barcode number if visible (e.g. 012345678901)",
    "sku": "SKU/item code if visible (e.g. ITM-4523)",
    "quantity": 1,
    "unit": "each",
    "size": "pack size if visible (e.g. 10lb, 750ml, 6-pack)",
    "unitPrice": 0.00,
    "totalPrice": 0.00
  }],
  "subtotal": 0.00,
  "tax": 0.00,
  "total": 0.00,
  "paymentMethod": "cash or card or null",
  "invoiceNumber": "invoice/receipt number if visible"
}
Rules:
- Extract EVERY line item, do not skip any
- "name" should be a clean, short product name suitable for a catalog
- "description" should be the EXACT text as printed on the receipt for that item
- Capture UPC/barcode numbers, SKU/item codes, brand names wherever visible
- "size" is the package size (10lb, 750ml, 24oz, 6-pack, etc)
- For quantity, default to 1 if not clear
- For unit, guess from context (lb, kg, each, oz, case, bottle, bag, etc)
- If a value is not visible, use null
Return ONLY valid JSON.`;

  const isPdf = mediaType === 'application/pdf';
  const validImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

  // If media type isn't recognized as image or PDF, default to jpeg
  const resolvedMediaType = isPdf ? 'application/pdf' : (validImageTypes.includes(mediaType) ? mediaType : 'image/jpeg');

  const contentBlock = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64Data } }
    : { type: 'image', source: { type: 'base64', media_type: resolvedMediaType, data: base64Data } };

  const visionResponse = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    messages: [{
      role: 'user',
      content: [contentBlock, { type: 'text', text: promptText }],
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
    // First pass: identify which items need categorization (not yet in catalog)
    const itemsToCateg = [];
    const itemIndices = [];
    const existingMatches = {}; // index -> existing catalog item

    for (let i = 0; i < extracted.items.length; i++) {
      const item = extracted.items[i];
      if (item.name) {
        const existingItem = await findMatchingItem({
          name: item.name,
          upc: item.upc,
          sku: item.sku,
          brand: item.brand,
          description: item.description,
        });
        if (existingItem) {
          existingMatches[i] = existingItem;
        } else {
          itemsToCateg.push(item);
          itemIndices.push(i);
        }
      }
    }

    // Batch categorize new items with AI
    let categorized = [];
    if (itemsToCateg.length > 0) {
      try {
        categorized = await categorizeItems(itemsToCateg);
      } catch (e) {
        console.error('AI categorization failed, falling back to keyword:', e.message);
        categorized = itemsToCateg.map(item => ({ ...item, category: guessCategory(item.name) }));
      }
    }

    // Build a map from original index to AI-assigned category
    const categoryMap = {};
    for (let j = 0; j < itemIndices.length; j++) {
      categoryMap[itemIndices[j]] = categorized[j]?.category || 'other';
    }

    // Second pass: create catalog entries and build matched items
    for (let i = 0; i < extracted.items.length; i++) {
      const item = extracted.items[i];
      let catalogResult = { id: null, isNew: false };

      if (item.name) {
        if (existingMatches[i]) {
          catalogResult = { id: existingMatches[i].id, isNew: false };
        } else {
          const category = categoryMap[i] || guessCategory(item.name);
          const newItem = await ItemCatalog.create({
            name: item.name,
            description: item.description || null,
            category,
            brand: item.brand || null,
            upc: item.upc || null,
            sku: item.sku || null,
            defaultUnit: item.unit || 'each',
            defaultSize: item.size || null,
            isNew: true,
            tenantId: 1,
          });
          catalogResult = { id: newItem.id, isNew: true };
        }

        // Update existing catalog item with new info if fields were empty
        if (catalogResult.id && !catalogResult.isNew) {
          const updates = {};
          const existing = await ItemCatalog.findByPk(catalogResult.id);
          if (existing) {
            if (!existing.upc && item.upc) updates.upc = item.upc;
            if (!existing.sku && item.sku) updates.sku = item.sku;
            if (!existing.brand && item.brand) updates.brand = item.brand;
            if (!existing.description && item.description) updates.description = item.description;
            if (!existing.defaultSize && item.size) updates.defaultSize = item.size;
            if (Object.keys(updates).length > 0) await existing.update(updates);
          }
        }
      }

      matchedItems.push({
        name: item.name,
        description: item.description || null,
        brand: item.brand || null,
        upc: item.upc || null,
        sku: item.sku || null,
        size: item.size || null,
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
