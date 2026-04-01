const express = require('express');
const router = express.Router();
const { Role, RolePrivilege } = require('../models');

const ALL_FEATURES = [
  'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact',
  'whatif', 'leave', 'reports', 'inventory', 'cost_analytics', 'settings',
  'inventory_settings',
  'emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave',
];

// GET /api/roles — list all roles with privileges
router.get('/', async (req, res) => {
  try {
    const roles = await Role.findAll({
      include: [{ model: RolePrivilege, as: 'privileges' }],
      order: [['id', 'ASC']],
    });
    res.json(roles);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// GET /api/roles/:id — get single role with privileges
router.get('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }
    res.json(role);
  } catch (error) {
    console.error('Error fetching role:', error);
    res.status(500).json({ error: 'Failed to fetch role' });
  }
});

// POST /api/roles — create custom role
router.post('/', async (req, res) => {
  try {
    const { name, tenantId, privileges } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ error: 'Please fill in required fields: name' });
    }

    const role = await Role.create({
      name,
      tenantId: tenantId || 1,
    });

    // Create RolePrivilege entries for all 18 features
    const privilegeEntries = ALL_FEATURES.map((feature) => ({
      roleId: role.id,
      feature,
      allowed: privileges && privileges[feature] === true ? true : false,
    }));

    await RolePrivilege.bulkCreate(privilegeEntries);

    // Re-fetch with privileges included
    const created = await Role.findByPk(role.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });

    res.status(201).json(created);
  } catch (error) {
    console.error('Error creating role:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// PUT /api/roles/:id — update role name
router.put('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    if (req.body.name !== undefined) {
      await role.update({ name: req.body.name });
    }

    res.json(role);
  } catch (error) {
    console.error('Error updating role:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// PUT /api/roles/:id/privileges — update privilege matrix
router.put('/:id/privileges', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    const { privileges } = req.body;

    if (privileges) {
      for (const feature of Object.keys(privileges)) {
        await RolePrivilege.update(
          { allowed: privileges[feature] === true },
          { where: { roleId: role.id, feature } }
        );
      }
    }

    // Re-fetch with privileges included
    const updated = await Role.findByPk(role.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });

    res.json(updated);
  } catch (error) {
    console.error('Error updating role privileges:', error);
    res.status(500).json({ error: 'Failed to update role privileges' });
  }
});

// DELETE /api/roles/:id — delete role
router.delete('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
    }

    if (role.isSystem) {
      return res.status(403).json({ error: 'Cannot delete system roles' });
    }

    await role.destroy();
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

module.exports = router;
