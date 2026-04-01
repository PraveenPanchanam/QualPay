const express = require('express');
const router = express.Router();
const { Vendor, Purchase } = require('../models');

// GET /api/vendors — list all vendors
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.type) {
      where.type = req.query.type;
    }

    const vendors = await Vendor.findAll({
      where,
      order: [['name', 'ASC']],
    });
    res.json(vendors);
  } catch (error) {
    console.error('Error fetching vendors:', error);
    res.status(500).json({ error: 'Failed to fetch vendors' });
  }
});

// GET /api/vendors/:id — get single vendor
router.get('/:id', async (req, res) => {
  try {
    const vendor = await Vendor.findByPk(req.params.id, {
      include: [
        { model: Purchase, as: 'purchases' },
      ],
    });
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

    const vendor = await Vendor.create({
      name,
      type: type || 'regular',
      categoryFocus,
      contact,
      phone,
      email,
      address,
      notes,
      tenantId: tenantId || 1,
    });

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
    const vendor = await Vendor.findByPk(req.params.id);
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' });
    }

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

    await vendor.update(updates);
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
    const vendor = await Vendor.findByPk(req.params.id);
    if (!vendor) {
      return res.status(404).json({ error: 'Vendor not found' });
    }

    // Check if vendor has purchases — refuse to delete if so
    const purchaseCount = await Purchase.count({ where: { vendorId: vendor.id } });
    if (purchaseCount > 0) {
      return res.status(409).json({
        error: `Cannot delete vendor with ${purchaseCount} existing purchase(s). Remove purchases first.`,
      });
    }

    await vendor.destroy();
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting vendor:', error);
    res.status(500).json({ error: 'Failed to delete vendor' });
  }
});

module.exports = router;
