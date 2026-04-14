const express = require('express');
const router = express.Router();
const { Vendor, Purchase } = require('../models');
const { withTx } = require('../utils/withTx');

// GET /api/vendors — list all vendors
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.type) {
      where.type = req.query.type;
    }

    const vendors = await withTx(req, (tx) =>
      Vendor.findAll({
        where,
        order: [['name', 'ASC']],
        transaction: tx,
      })
    );
    res.json(vendors);
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({ error: 'Failed to fetch vendors' });
  }
});

// GET /api/vendors/:id — get single vendor
router.get('/:id', async (req, res) => {
  try {
    const vendor = await withTx(req, (tx) =>
      Vendor.findByPk(req.params.id, {
        include: [
          { model: Purchase, as: 'purchases' },
        ],
        transaction: tx,
      })
    );
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' });
    }
    res.json(vendor);
  } catch (error) {
    console.error('Error fetching vendor:', error);
    res.status(500).json({ error: 'Failed to fetch vendor' });
  }
});

// POST /api/vendors — create new vendor
router.post('/', async (req, res) => {
  try {
    const {
      name, type, categoryFocus, contact, phone, email, address, notes, tenantId,
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({
        error: 'Please fill in required fields: Name',
      });
    }

    const vendor = await withTx(req, (tx) =>
      Vendor.create(
        {
          name,
          type: type || 'regular',
          categoryFocus,
          contact,
          phone,
          email,
          address,
          notes,
          tenantId: tenantId || 1,
        },
        { transaction: tx }
      )
    );

    res.status(201).json(vendor);
  } catch (error) {
    console.error('Error creating vendor:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create vendor' });
  }
});

// PUT /api/vendors/:id — update vendor
router.put('/:id', async (req, res) => {
  try {
    const vendor = await withTx(req, async (tx) => {
      const v = await Vendor.findByPk(req.params.id, { transaction: tx });
      if (!v) return null;

      const allowedFields = [
        'name', 'type', 'categoryFocus', 'contact', 'phone', 'email',
        'address', 'notes', 'tenantId',
      ];

      const updates = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      await v.update(updates, { transaction: tx });
      return v;
    });

    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' });
    }
    res.json(vendor);
  } catch (error) {
    console.error('Error updating vendor:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update vendor' });
  }
});

// DELETE /api/vendors/:id — delete vendor
router.delete('/:id', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const vendor = await Vendor.findByPk(req.params.id, { transaction: tx });
      if (!vendor) return { code: 404, body: { error: 'Vendor not found' } };

      // Check if vendor has purchases — refuse to delete if so
      const purchaseCount = await Purchase.count({
        where: { vendorId: vendor.id },
        transaction: tx,
      });
      if (purchaseCount > 0) {
        return {
          code: 409,
          body: {
            error: `Cannot delete vendor with ${purchaseCount} existing purchase(s). Remove purchases first.`,
          },
        };
      }

      await vendor.destroy({ transaction: tx });
      return { code: 204 };
    });

    if (outcome.code === 204) return res.status(204).send();
    return res.status(outcome.code).json(outcome.body);
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({ error: 'Failed to delete vendor' });
  }
});

module.exports = router;
