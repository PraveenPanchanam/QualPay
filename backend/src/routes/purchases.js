const express = require('express');
const router = express.Router();
const { Purchase, PurchaseItem, Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');

// GET /api/purchases — list purchases with vendor name
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.vendorId) {
      where.vendorId = req.query.vendorId;
    }
    if (req.query.startDate) {
      where.date = { ...(where.date || {}), [Op.gte]: req.query.startDate };
    }
    if (req.query.endDate) {
      where.date = { ...(where.date || {}), [Op.lte]: req.query.endDate };
    }

    const purchases = await Purchase.findAll({
      where,
      include: [
        { model: Vendor, as: 'vendor' },
        { model: PurchaseItem, as: 'items' },
      ],
      order: [['date', 'DESC']],
    });
    res.json(purchases);
  } catch (error) {
    console.error('Error fetching purchases:', error);
    res.status(500).json({ error: 'Failed to fetch purchases' });
  }
});

// GET /api/purchases/:id — single purchase with vendor + items
router.get('/:id', async (req, res) => {
  try {
    const purchase = await Purchase.findByPk(req.params.id, {
      include: [
        { model: Vendor, as: 'vendor' },
        {
          model: PurchaseItem,
          as: 'items',
          include: [{ model: ItemCatalog, as: 'catalogItem' }],
        },
      ],
    });
    if (!purchase) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    res.json(purchase);
  } catch (error) {
    console.error('Error fetching purchase:', error);
    res.status(500).json({ error: 'Failed to fetch purchase' });
  }
});

// POST /api/purchases — create purchase with line items
router.post('/', async (req, res) => {
  try {
    const {
      vendorId, date, receiptImageUrl, receiptSource, originalLink,
      subtotal, tax, total, paymentMethod, notes, items,
    } = req.body;

    const purchase = await Purchase.create({
      tenantId: 1,
      vendorId,
      date,
      receiptImageUrl,
      receiptSource,
      originalLink,
      subtotal,
      tax,
      total,
      paymentMethod,
      notes,
    });

    if (items && items.length > 0) {
      const purchaseItems = items.map((item) => ({
        purchaseId: purchase.id,
        itemId: item.itemId,
        quantity: item.quantity,
        unit: item.unit,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        rawName: item.rawName,
      }));
      await PurchaseItem.bulkCreate(purchaseItems);
    }

    // Re-fetch with associations to return complete data
    const created = await Purchase.findByPk(purchase.id, {
      include: [
        { model: Vendor, as: 'vendor' },
        { model: PurchaseItem, as: 'items' },
      ],
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating purchase:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create purchase' });
  }
});

// DELETE /api/purchases/:id — delete purchase (CASCADE deletes items)
router.delete('/:id', async (req, res) => {
  try {
    const purchase = await Purchase.findByPk(req.params.id);
    if (!purchase) {
      return res.status(404).json({ error: 'Purchase not found' });
    }

    await purchase.destroy();
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting purchase:', error);
    res.status(500).json({ error: 'Failed to delete purchase' });
  }
});

module.exports = router;
