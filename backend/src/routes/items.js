const express = require('express');
const router = express.Router();
const { ItemCatalog, PurchaseItem } = require('../models');
const { Op } = require('sequelize');
const { categorizeItems } = require('../utils/categorize');

// GET /api/items — list items with optional filters
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.category) {
      where.category = req.query.category;
    }
    if (req.query.search) {
      where.name = { [Op.iLike]: `%${req.query.search}%` };
    }
    if (req.query.isNew === 'true') {
      where.isNew = true;
    }

    const items = await ItemCatalog.findAll({
      where,
      order: [['name', 'ASC']],
    });
    res.json(items);
  } catch (error) {
    console.error('Error fetching items:', error);
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

// GET /api/items/categories — distinct categories (for filter dropdowns)
router.get('/categories', async (req, res) => {
  try {
    const results = await ItemCatalog.findAll({
      attributes: ['category'],
      group: ['category'],
      order: [['category', 'ASC']],
    });
    const categories = results.map((r) => r.category);
    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// POST /api/items/deduplicate — run deduplication on the entire catalog
router.post('/deduplicate', async (req, res) => {
  try {
    const { deduplicateItems } = require('../utils/deduplicateItems');
    const report = await deduplicateItems();
    res.json(report);
  } catch (error) {
    console.error('Error deduplicating items:', error);
    res.status(500).json({ error: 'Failed to deduplicate items' });
  }
});

// POST /api/items/recategorize — re-run AI categorization on items
router.post('/recategorize', async (req, res) => {
  try {
    const { itemIds } = req.body; // optional - if empty, recategorize all isNew items
    const where = itemIds && itemIds.length > 0 ? { id: itemIds } : { isNew: true };
    const items = await ItemCatalog.findAll({ where });

    if (items.length === 0) {
      return res.json({ updated: 0, items: [] });
    }

    const categorized = await categorizeItems(
      items.map(i => ({ name: i.name, brand: i.brand, description: i.description }))
    );

    for (let i = 0; i < items.length; i++) {
      await items[i].update({ category: categorized[i].category });
    }

    const updated = await ItemCatalog.findAll({ where });
    res.json({ updated: items.length, items: updated });
  } catch (error) {
    console.error('Error recategorizing items:', error);
    res.status(500).json({ error: 'Failed to recategorize items' });
  }
});

// GET /api/items/:id — single item
router.get('/:id', async (req, res) => {
  try {
    const item = await ItemCatalog.findByPk(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
    res.json(item);
  } catch (error) {
    console.error('Error fetching item:', error);
    res.status(500).json({ error: 'Failed to fetch item' });
  }
});

// POST /api/items — create item
router.post('/', async (req, res) => {
  try {
    const { name, category, defaultUnit, isNew } = req.body;

    const missing = [];
    if (!name || !name.trim()) missing.push('name');
    if (!category || !category.trim()) missing.push('category');
    if (missing.length > 0) {
      return res.status(400).json({
        error: `Please fill in required fields: ${missing.join(', ')}`,
      });
    }

    const item = await ItemCatalog.create({
      name,
      category,
      defaultUnit: defaultUnit || 'each',
      isNew: isNew !== undefined ? isNew : true,
      tenantId: 1,
    });

    res.status(201).json(item);
  } catch (error) {
    console.error('Error creating item:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create item' });
  }
});

// PUT /api/items/:id — update item
router.put('/:id', async (req, res) => {
  try {
    const item = await ItemCatalog.findByPk(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const allowedFields = ['name', 'category', 'defaultUnit', 'isNew'];

    const updates = {};
    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates[field] = req.body[field];
      }
    }

    await item.update(updates);
    res.json(item);
  } catch (error) {
    console.error('Error updating item:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update item' });
  }
});

// DELETE /api/items/:id — delete item (409 if referenced by purchase_items)
router.delete('/:id', async (req, res) => {
  try {
    const item = await ItemCatalog.findByPk(req.params.id);
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }

    const referenceCount = await PurchaseItem.count({
      where: { itemId: item.id },
    });
    if (referenceCount > 0) {
      return res.status(409).json({
        error: 'Cannot delete item: it is referenced by existing purchase items',
      });
    }

    await item.destroy();
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting item:', error);
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

module.exports = router;
