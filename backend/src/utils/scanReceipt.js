const { Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');
const { getAnthropicApiKey } = require('./getApiKey');
const { categorizeItems } = require('./categorize');
const { findMatchingItem } = require('./deduplicateItems');
const { validateScanResult } = require('./validateScan');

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
async function scanReceiptImage(base64Data, mediaType, receiptImageUrl, options = {}) {
  const { fileName, tx } = options;
  // Get API key — thread tx so the TenantSetting lookup hits the tenant schema.
  const apiKey = await getAnthropicApiKey(1, tx);
  if (!apiKey) {
    throw new Error('Anthropic API key not configured. Go to Inventory Settings to add your API key.');
  }

  // Call Claude Vision
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });

  // Build the content block based on media type
  const promptText = `You are an expert invoice data extractor. Extract ALL information from this receipt/invoice with HIGH ACCURACY.

Return ONLY a valid JSON object (no markdown, no explanation) with this exact structure:
{
  "vendor": "store/vendor name as printed on invoice header",
  "date": "YYYY-MM-DD (the invoice/delivery date, NOT today's date)",
  "items": [{
    "name": "short item name (e.g. Basmati Rice)",
    "description": "full description EXACTLY as printed on the receipt line",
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

CRITICAL RULES FOR ACCURACY:
1. Extract EVERY line item — do not skip any, including deposits, credits, returns, fees, delivery charges
2. For each item: totalPrice = quantity × unitPrice. Verify this math is correct.
3. Negative amounts (credits, returns, deposits returned) should have NEGATIVE totalPrice values
4. "subtotal" = the printed subtotal on the invoice (sum before tax). If not printed, calculate it as the sum of all item totalPrice values.
5. "tax" = the printed tax amount. Use 0 if no tax is shown.
6. "total" = the FINAL total as printed on the invoice (the amount due/paid). This is the most important number — get it right.
7. VERIFY: subtotal + tax should approximately equal total. If they don't match, re-check your extraction.
8. VERIFY: the sum of all item totalPrice values should approximately equal subtotal. If they don't match, you may have missed items or gotten prices wrong.
9. If the invoice has MULTIPLE pages, extract items from ALL pages.
10. "vendor" = the company name from the invoice header/letterhead, NOT the customer/buyer name
11. "date" = the invoice date or delivery date printed on the document
12. For quantity, default to 1 if not clear
13. For unit, guess from context (lb, kg, each, oz, case, bottle, bag, box, keg, etc)
14. Capture UPC/barcode numbers, SKU/item codes, brand names wherever visible
15. If a value is not visible, use null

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
    max_tokens: 16384,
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
    // Try to repair truncated JSON — close open arrays/objects
    console.error('Failed to parse Claude response, attempting repair...');
    let repaired = responseText;
    // Count open brackets
    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;
    // Remove trailing comma if present
    repaired = repaired.replace(/,\s*$/, '');
    // Close open structures
    for (let i = 0; i < openBrackets - closeBrackets; i++) repaired += ']';
    for (let i = 0; i < openBraces - closeBraces; i++) repaired += '}';
    try {
      extracted = JSON.parse(repaired);
      console.log('Successfully repaired truncated JSON response');
    } catch (repairError) {
      console.error('Failed to repair Claude response:', responseText.slice(0, 500));
      const err = new Error('Failed to parse receipt data from image');
      err.rawResponse = responseText;
      err.statusCode = 422;
      throw err;
    }
  }

  // Auto-match vendor with normalized comparison
  const normalizeVendorName = (name) => {
    const str = typeof name === 'string' ? name : (name?.name || String(name || ''));
    return str.toLowerCase().replace(/[^a-z0-9\s]/g, '').replace(/\s+/g, ' ').trim();
  };

  let vendorResult = { id: null, name: extracted.vendor, isNew: false };
  if (extracted.vendor) {
    // Try exact iLike first
    let existingVendor = await Vendor.findOne({
      where: { name: { [Op.iLike]: `%${extracted.vendor}%` } },
      transaction: tx,
    });

    // If not found, try normalized comparison (strips dashes, punctuation)
    if (!existingVendor) {
      const normalizedNew = normalizeVendorName(extracted.vendor);
      if (normalizedNew.length >= 3) {
        const allVendors = await Vendor.findAll({ transaction: tx });
        existingVendor = allVendors.find(v => {
          const normalizedExisting = normalizeVendorName(v.name);
          return normalizedExisting.includes(normalizedNew) || normalizedNew.includes(normalizedExisting);
        });
      }
    }

    if (existingVendor) {
      vendorResult = { id: existingVendor.id, name: existingVendor.name, isNew: false };
    } else {
      const newVendor = await Vendor.create(
        {
          name: extracted.vendor,
          type: 'one-off',
          tenantId: 1,
        },
        { transaction: tx }
      );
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
        }, tx);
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
        categorized = await categorizeItems(itemsToCateg, tx);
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
          const newItem = await ItemCatalog.create(
            {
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
            },
            { transaction: tx }
          );
          catalogResult = { id: newItem.id, isNew: true };
        }

        // Update existing catalog item with new info if fields were empty
        if (catalogResult.id && !catalogResult.isNew) {
          const updates = {};
          const existing = await ItemCatalog.findByPk(catalogResult.id, { transaction: tx });
          if (existing) {
            if (!existing.upc && item.upc) updates.upc = item.upc;
            if (!existing.sku && item.sku) updates.sku = item.sku;
            if (!existing.brand && item.brand) updates.brand = item.brand;
            if (!existing.description && item.description) updates.description = item.description;
            if (!existing.defaultSize && item.size) updates.defaultSize = item.size;
            if (Object.keys(updates).length > 0) await existing.update(updates, { transaction: tx });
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

  const result = {
    vendor: vendorResult,
    date: extracted.date || null,
    items: matchedItems,
    subtotal: extracted.subtotal || 0,
    tax: extracted.tax || 0,
    total: extracted.total || 0,
    paymentMethod: extracted.paymentMethod || null,
    invoiceNumber: extracted.invoiceNumber || null,
    receiptImageUrl,
  };

  // Run validation on the result
  const validation = validateScanResult(result);
  result.validation = validation;

  // Smart retry: keep retrying until score reaches 100 or max retries exhausted
  // When deferRetry is set, skip inline retries (batch mode — retries happen after all files are processed)
  const MAX_RETRIES = 3;
  let bestResult = result;
  let bestValidation = validation;

  if (bestValidation.score < 100 && !options._isRetry && !options.deferRetry) {
    for (let attempt = 0; attempt < MAX_RETRIES && bestValidation.score < 100; attempt++) {
      console.log(`[Scan Validation] Score ${bestValidation.score}/100 for "${fileName || 'upload'}" (attempt ${attempt + 1}/${MAX_RETRIES}) — retrying with issue-specific prompt`);

      try {
        const issueHints = bestValidation.issues.map(i => `- ${i.message}`).join('\n');
        const retryResult = await scanReceiptImageWithFeedback(
          base64Data, mediaType, receiptImageUrl, fileName, issueHints, bestResult, tx
        );
        const retryValidation = validateScanResult(retryResult);
        retryResult.validation = retryValidation;

        if (retryValidation.score > bestValidation.score) {
          console.log(`[Scan Validation] Retry improved: ${bestValidation.score} -> ${retryValidation.score}`);
          bestResult = retryResult;
          bestValidation = retryValidation;
        } else {
          console.log(`[Scan Validation] Retry did not improve (${retryValidation.score} <= ${bestValidation.score}), stopping`);
          break;
        }
      } catch (retryErr) {
        console.error('[Scan Validation] Retry failed:', retryErr.message);
        break;
      }
    }
  }

  if (bestValidation.score < 100 && options.deferRetry) {
    console.log(`[Scan Validation] Score ${bestValidation.score}/100 for "${fileName || 'upload'}" — retry deferred to post-processing`);
  } else if (bestValidation.score >= 100) {
    console.log(`[Scan Validation] Perfect score 100 for "${fileName || 'upload'}"`);
  }

  return bestResult;
}

/**
 * Smart retry with specific feedback about what went wrong in the previous attempt.
 */
async function scanReceiptImageWithFeedback(base64Data, mediaType, receiptImageUrl, fileName, issueHints, previousResult, tx) {
  const apiKey = await getAnthropicApiKey(1, tx);
  if (!apiKey) throw new Error('Anthropic API key not configured.');

  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });

  const prevTotal = previousResult?.total || 0;
  const prevSubtotal = previousResult?.subtotal || 0;
  const prevItemCount = previousResult?.items?.length || 0;
  const prevVendor = previousResult?.vendor?.name || '';

  const feedbackPrompt = `You previously extracted data from this invoice but there were accuracy issues:
${issueHints}

Previous extraction had: vendor="${prevVendor}", ${prevItemCount} items, subtotal=$${prevSubtotal}, total=$${prevTotal}
${fileName ? `File name hint: "${fileName}" — this may indicate the vendor.` : ''}

Please re-extract MORE CAREFULLY. Pay special attention to:
1. The VENDOR NAME from the invoice header/letterhead
2. The FINAL TOTAL (amount due/paid) — this is the single most important number
3. The SUBTOTAL (sum before tax) — calculate it from items if not printed
4. Extract ALL line items including deposits, credits, returns, fees, delivery charges
5. For each item verify: totalPrice = quantity × unitPrice
6. Negative amounts for credits/returns should have negative totalPrice

Return ONLY a valid JSON object with this structure:
{
  "vendor": "vendor name from letterhead",
  "date": "YYYY-MM-DD",
  "items": [{"name":"","description":"","brand":null,"upc":null,"sku":null,"quantity":1,"unit":"each","size":null,"unitPrice":0.00,"totalPrice":0.00}],
  "subtotal": 0.00,
  "tax": 0.00,
  "total": 0.00,
  "paymentMethod": null,
  "invoiceNumber": null
}
Return ONLY valid JSON, no markdown.`;

  const isPdf = mediaType === 'application/pdf';
  const validImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const resolvedMediaType = isPdf ? 'application/pdf' : (validImageTypes.includes(mediaType) ? mediaType : 'image/jpeg');
  const contentBlock = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64Data } }
    : { type: 'image', source: { type: 'base64', media_type: resolvedMediaType, data: base64Data } };

  const visionResponse = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 16384,
    messages: [{
      role: 'user',
      content: [contentBlock, { type: 'text', text: feedbackPrompt }],
    }],
  });

  let responseText = visionResponse.content[0].text;
  responseText = responseText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();

  let extracted;
  try {
    extracted = JSON.parse(responseText);
  } catch (parseError) {
    let repaired = responseText.replace(/,\s*$/, '');
    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;
    for (let i = 0; i < openBrackets - closeBrackets; i++) repaired += ']';
    for (let i = 0; i < openBraces - closeBraces; i++) repaired += '}';
    extracted = JSON.parse(repaired);
  }

  return {
    vendor: { id: null, name: extracted.vendor || '', isNew: false },
    date: extracted.date || null,
    items: (extracted.items || []).map(item => ({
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
      catalogItem: { id: null, isNew: false },
    })),
    subtotal: extracted.subtotal || 0,
    tax: extracted.tax || 0,
    total: extracted.total || 0,
    paymentMethod: extracted.paymentMethod || null,
    invoiceNumber: extracted.invoiceNumber || null,
    receiptImageUrl,
  };
}

/**
 * Legacy enhanced re-scan (kept for backward compatibility).
 */
async function scanReceiptImageWithEnhancedPrompt(base64Data, mediaType, receiptImageUrl, fileName, tx) {
  // Re-run scanReceiptImage but with a modified prompt approach
  // We call the same function with _isRetry flag to prevent infinite recursion
  // The enhanced context is passed through the fileName in the extraction step

  const apiKey = await getAnthropicApiKey(1, tx);
  if (!apiKey) throw new Error('Anthropic API key not configured.');

  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });

  const enhancedPrompt = `IMPORTANT CONTEXT: The file name is "${fileName}". This may indicate the vendor name. Please use this as a hint.

You are an expert invoice data extractor. Extract ALL information with HIGH ACCURACY.

Return ONLY a valid JSON object (no markdown) with this structure:
{
  "vendor": "store/vendor name from invoice header (hint: file name is ${fileName})",
  "date": "YYYY-MM-DD (invoice/delivery date, NOT today)",
  "items": [{
    "name": "short item name", "description": "full text as printed",
    "brand": "brand or null", "upc": "UPC or null", "sku": "SKU or null",
    "quantity": 1, "unit": "each", "size": "pack size or null",
    "unitPrice": 0.00, "totalPrice": 0.00
  }],
  "subtotal": 0.00, "tax": 0.00, "total": 0.00,
  "paymentMethod": "cash/card/null", "invoiceNumber": "number or null"
}

CRITICAL:
1. Extract EVERY line item including deposits, credits, returns, fees
2. totalPrice = quantity × unitPrice — VERIFY the math
3. Negative amounts (credits/returns) = NEGATIVE totalPrice
4. subtotal = sum of all items (or printed subtotal). tax = printed tax. total = FINAL amount due.
5. VERIFY: subtotal + tax ≈ total. Sum of items ≈ subtotal.
6. vendor = company name from letterhead, NOT the buyer
7. Extract from ALL pages if multi-page

Return ONLY valid JSON.`;

  const isPdf = mediaType === 'application/pdf';
  const validImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  const resolvedMediaType = isPdf ? 'application/pdf' : (validImageTypes.includes(mediaType) ? mediaType : 'image/jpeg');

  const contentBlock = isPdf
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: base64Data } }
    : { type: 'image', source: { type: 'base64', media_type: resolvedMediaType, data: base64Data } };

  const visionResponse = await client.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 16384,
    messages: [{
      role: 'user',
      content: [contentBlock, { type: 'text', text: enhancedPrompt }],
    }],
  });

  let responseText = visionResponse.content[0].text;
  responseText = responseText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();

  let extracted;
  try {
    extracted = JSON.parse(responseText);
  } catch (parseError) {
    let repaired = responseText;
    const openBraces = (repaired.match(/{/g) || []).length;
    const closeBraces = (repaired.match(/}/g) || []).length;
    const openBrackets = (repaired.match(/\[/g) || []).length;
    const closeBrackets = (repaired.match(/\]/g) || []).length;
    repaired = repaired.replace(/,\s*$/, '');
    for (let i = 0; i < openBrackets - closeBrackets; i++) repaired += ']';
    for (let i = 0; i < openBraces - closeBraces; i++) repaired += '}';
    extracted = JSON.parse(repaired);
  }

  // Build a minimal result for validation (skip vendor/item matching for retry check)
  return {
    vendor: { id: null, name: extracted.vendor || '', isNew: false },
    date: extracted.date || null,
    items: (extracted.items || []).map(item => ({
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
      catalogItem: { id: null, isNew: false },
    })),
    subtotal: extracted.subtotal || 0,
    tax: extracted.tax || 0,
    total: extracted.total || 0,
    paymentMethod: extracted.paymentMethod || null,
    invoiceNumber: extracted.invoiceNumber || null,
    receiptImageUrl,
    _enhancedRetry: true,
  };
}

module.exports = { scanReceiptImage, guessCategory };
