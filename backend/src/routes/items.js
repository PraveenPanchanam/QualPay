const express = require('express');
const router = express.Router();
const { ItemCatalog, PurchaseItem } = require('../models');
const { Op } = require('sequelize');
const { categorizeItems } = require('../utils/categorize');
const { withTx } = require('../utils/withTx');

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

    const items = await withTx(req, (tx) =>
      ItemCatalog.findAll({
        where,
        order: [['name', 'ASC']],
        transaction: tx,
      })
    );
    res.json(items);
  } catch (error) {
    console.error('Error fetching items:', error);
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

// GET /api/items/categories — distinct categories (for filter dropdowns)
router.get('/categories', async (req, res) => {
  try {
    const results = await withTx(req, (tx) =>
      ItemCatalog.findAll({
        attributes: ['category'],
        group: ['category'],
        order: [['category', 'ASC']],
        transaction: tx,
      })
    );
    const categories = results.map((r) => r.category);
    res.json(categories);
  } catch (error) {
    console.error('Error fetching categories:', error);
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// GET /api/items/duplicates — preview duplicate groups for admin review (does NOT delete)
router.get('/duplicates', async (req, res) => {
  try {
    const { previewDuplicates } = require('../utils/deduplicateItems');
    const preview = await withTx(req, (tx) => previewDuplicates(1, tx));
    res.json(preview);
  } catch (error) {
    console.error('Error previewing duplicates:', error);
    res.status(500).json({ error: 'Failed to find duplicates' });
  }
});

// POST /api/items/deduplicate — merge ONLY admin-approved duplicate groups
router.post('/deduplicate', async (req, res) => {
  try {
    const { approvedGroupIds } = req.body;
    if (!approvedGroupIds || !Array.isArray(approvedGroupIds) || approvedGroupIds.length === 0) {
      return res.status(400).json({ error: 'Please provide approvedGroupIds array with the groups you want to merge.' });
    }
    const { applyMerge } = require('../utils/deduplicateItems');
    const report = await withTx(req, (tx) => applyMerge(approvedGroupIds, 1, tx));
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

    const outcome = await withTx(req, async (tx) => {
      const items = await ItemCatalog.findAll({ where, transaction: tx });

      if (items.length === 0) {
        return { updated: 0, items: [] };
      }

      const categorized = await categorizeItems(
        items.map(i => ({ name: i.name, brand: i.brand, description: i.description }))
      );

      for (let i = 0; i < items.length; i++) {
        await items[i].update({ category: categorized[i].category }, { transaction: tx });
      }

      const updated = await ItemCatalog.findAll({ where, transaction: tx });
      return { updated: items.length, items: updated };
    });

    res.json(outcome);
  } catch (error) {
    console.error('Error recategorizing items:', error);
    res.status(500).json({ error: 'Failed to recategorize items' });
  }
});

// GET /api/items/:id — single item
router.get('/:id', async (req, res) => {
  try {
    const item = await withTx(req, (tx) =>
      ItemCatalog.findByPk(req.params.id, { transaction: tx })
    );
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

    const item = await withTx(req, (tx) =>
      ItemCatalog.create(
        {
          name,
          category,
          defaultUnit: defaultUnit || 'each',
          isNew: isNew !== undefined ? isNew : true,
          tenantId: 1,
        },
        { transaction: tx }
      )
    );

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
    const item = await withTx(req, async (tx) => {
      const it = await ItemCatalog.findByPk(req.params.id, { transaction: tx });
      if (!it) return null;

      const allowedFields = ['name', 'category', 'defaultUnit', 'isNew'];

      const updates = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      await it.update(updates, { transaction: tx });
      return it;
    });
    if (!item) {
      return res.status(404).json({ error: 'Item not found' });
    }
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
    const outcome = await withTx(req, async (tx) => {
      const item = await ItemCatalog.findByPk(req.params.id, { transaction: tx });
      if (!item) return { code: 404, body: { error: 'Item not found' } };

      const referenceCount = await PurchaseItem.count({
        where: { itemId: item.id },
        transaction: tx,
      });
      if (referenceCount > 0) {
        return {
          code: 409,
          body: { error: 'Cannot delete item: it is referenced by existing purchase items' },
        };
      }

      await item.destroy({ transaction: tx });
      return { code: 204 };
    });

    if (outcome.code === 204) return res.status(204).send();
    return res.status(outcome.code).json(outcome.body);
  } catch (error) {
    console.error('Error deleting item:', error);
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

module.exports = router;
