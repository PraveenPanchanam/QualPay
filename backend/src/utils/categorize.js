const { getAnthropicApiKey } = require('./getApiKey');
const { ItemCatalog } = require('../models');

// Get existing category mappings as context for Claude.
// `tx` threads the caller's tenant transaction so the ItemCatalog read hits
// the right tenant schema via the middleware's SET LOCAL search_path.
async function getCategoryContext(tx) {
  const items = await ItemCatalog.findAll({
    where: { isNew: false }, // only reviewed/confirmed items
    attributes: ['name', 'category', 'brand'],
    limit: 100,
    order: [['updatedAt', 'DESC']],
    transaction: tx,
  });
  return items.map(i => `${i.name} (${i.brand || 'no brand'}) -> ${i.category}`).join('\n');
}

const VALID_CATEGORIES = [
  'produce', 'meats', 'dairy', 'dry_goods', 'spices', 'beverages',
  'oils', 'frozen', 'cleaning', 'paper_goods', 'disposables', 'equipment', 'other'
];

async function categorizeItems(items, tx) {
  // Pass tx so the TenantSetting lookup inside getAnthropicApiKey hits the
  // correct schema (falls back to env var if no tenant-scoped key is set).
  const apiKey = await getAnthropicApiKey(1, tx);
  if (!apiKey) {
    // Fallback to keyword matching
    return items.map(item => ({ ...item, category: keywordCategory(item.name) }));
  }

  const existingMappings = await getCategoryContext(tx);

  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey });

  const itemList = items.map((item, i) => `${i}: "${item.name}" (brand: ${item.brand || 'unknown'}, description: ${item.description || 'none'})`).join('\n');

  try {
    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001', // Fast + cheap for categorization
      max_tokens: 1024,
      messages: [{
        role: 'user',
        content: `Categorize these items for a restaurant inventory system.

Valid categories: ${VALID_CATEGORIES.join(', ')}

Here are examples of how similar items were previously categorized:
${existingMappings || 'No previous categorizations yet.'}

Items to categorize:
${itemList}

Return ONLY a JSON array of category strings, one per item, in the same order. Example: ["beverages", "meats", "produce"]
Return ONLY the JSON array, nothing else.`
      }],
    });

    let responseText = response.content[0].text.trim();
    responseText = responseText.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();

    const categories = JSON.parse(responseText);
    return items.map((item, i) => ({
      ...item,
      category: VALID_CATEGORIES.includes(categories[i]) ? categories[i] : keywordCategory(item.name),
    }));
  } catch (e) {
    console.error('Failed to categorize with AI:', e.message);
    return items.map(item => ({ ...item, category: keywordCategory(item.name) }));
  }
}

// Fallback keyword matching (same logic as guessCategory in scanReceipt.js)
function keywordCategory(itemName) {
  const name = (itemName || '').toLowerCase();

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

module.exports = { categorizeItems, VALID_CATEGORIES, keywordCategory };
