const express = require('express');
const router = express.Router();
const { Purchase, PurchaseItem, Vendor, ItemCatalog } = require('../models');
const { Op } = require('sequelize');
const { withTx } = require('../utils/withTx');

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

    const purchases = await withTx(req, (tx) =>
      Purchase.findAll({
        where,
        include: [
          { model: Vendor, as: 'vendor' },
          { model: PurchaseItem, as: 'items', include: [{ model: ItemCatalog, as: 'catalogItem' }] },
        ],
        order: [['date', 'DESC']],
        transaction: tx,
      })
    );
    res.json(purchases);
  } catch (error) {
    console.error('Error fetching purchases:', error);
    res.status(500).json({ error: 'Failed to fetch purchases' });
  }
});

// GET /api/purchases/:id — single purchase with vendor + items
router.get('/:id', async (req, res) => {
  try {
    const purchase = await withTx(req, (tx) =>
      Purchase.findByPk(req.params.id, {
        include: [
          { model: Vendor, as: 'vendor' },
          {
            model: PurchaseItem,
            as: 'items',
            include: [{ model: ItemCatalog, as: 'catalogItem' }],
          },
        ],
        transaction: tx,
      })
    );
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

    const created = await withTx(req, async (tx) => {
      const purchase = await Purchase.create(
        {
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
        },
        { transaction: tx }
      );

      if (items && items.length > 0) {
        const purchaseItems = items.map((item) => ({
          purchaseId: purchase.id,
          itemId: item.itemId || (item.catalogItem && item.catalogItem.id) || null,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          totalPrice: item.totalPrice,
          rawName: item.rawName || item.name || null,
          rawDescription: item.rawDescription || item.description || null,
          upc: item.upc || null,
          sku: item.sku || null,
          brand: item.brand || null,
          size: item.size || null,
        }));
        const createdPurchaseItems = await PurchaseItem.bulkCreate(purchaseItems, { transaction: tx });

        // Update catalog cost tracking for each item
        for (const item of createdPurchaseItems) {
          if (!item.itemId) continue;
          const catalogItem = await ItemCatalog.findByPk(item.itemId, { transaction: tx });
          if (!catalogItem) continue;

          // Get all purchase prices for this item
          const allPrices = await PurchaseItem.findAll({
            where: { itemId: item.itemId, unitPrice: { [Op.not]: null } },
            attributes: ['unitPrice'],
            transaction: tx,
          });
          const prices = allPrices.map(p => Number(p.unitPrice)).filter(p => p > 0);

          const updates = {
            lastPurchasePrice: Number(item.unitPrice) || null,
            lastPurchaseDate: purchase.date,
            lastVendorId: purchase.vendorId,
            totalPurchaseCount: prices.length,
          };
          if (prices.length > 0) {
            updates.avgPurchasePrice = Math.round((prices.reduce((s, p) => s + p, 0) / prices.length) * 100) / 100;
            updates.minPurchasePrice = Math.min(...prices);
            updates.maxPurchasePrice = Math.max(...prices);
          }
          await catalogItem.update(updates, { transaction: tx });
        }
      }

      // Re-fetch with associations to return complete data
      return Purchase.findByPk(purchase.id, {
        include: [
          { model: Vendor, as: 'vendor' },
          { model: PurchaseItem, as: 'items', include: [{ model: ItemCatalog, as: 'catalogItem' }] },
        ],
        transaction: tx,
      });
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
    const deleted = await withTx(req, async (tx) => {
      const purchase = await Purchase.findByPk(req.params.id, { transaction: tx });
      if (!purchase) return false;
      await purchase.destroy({ transaction: tx });
      return true;
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Purchase not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting purchase:', error);
    res.status(500).json({ error: 'Failed to delete purchase' });
  }
});

module.exports = router;
