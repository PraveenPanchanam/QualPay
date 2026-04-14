const express = require('express');
const router = express.Router();
const { Role, RolePrivilege } = require('../models');
const { withTx } = require('../utils/withTx');

const ALL_FEATURES = [
  'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact',
  'whatif', 'leave', 'reports', 'inventory', 'cost_analytics', 'settings',
  'inventory_settings',
  'emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave',
];

// GET /api/roles — list all roles with privileges
router.get('/', async (req, res) => {
  try {
    const roles = await withTx(req, (tx) =>
      Role.findAll({
        include: [{ model: RolePrivilege, as: 'privileges' }],
        order: [['id', 'ASC']],
        transaction: tx,
      })
    );
    res.json(roles);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// GET /api/roles/:id — get single role with privileges
router.get('/:id', async (req, res) => {
  try {
    const role = await withTx(req, (tx) =>
      Role.findByPk(req.params.id, {
        include: [{ model: RolePrivilege, as: 'privileges' }],
        transaction: tx,
      })
    );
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

    const created = await withTx(req, async (tx) => {
      const role = await Role.create(
        {
          name,
          tenantId: tenantId || 1,
        },
        { transaction: tx }
      );

      // Create RolePrivilege entries for all features
      const privilegeEntries = ALL_FEATURES.map((feature) => ({
        roleId: role.id,
        feature,
        allowed: privileges && privileges[feature] === true ? true : false,
      }));

      await RolePrivilege.bulkCreate(privilegeEntries, { transaction: tx });

      // Re-fetch with privileges included
      return Role.findByPk(role.id, {
        include: [{ model: RolePrivilege, as: 'privileges' }],
        transaction: tx,
      });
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
    const role = await withTx(req, async (tx) => {
      const r = await Role.findByPk(req.params.id, { transaction: tx });
      if (!r) return null;
      if (req.body.name !== undefined) {
        await r.update({ name: req.body.name }, { transaction: tx });
      }
      return r;
    });
    if (!role) {
      return res.status(404).json({ error: 'Role not found' });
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
    const updated = await withTx(req, async (tx) => {
      const role = await Role.findByPk(req.params.id, { transaction: tx });
      if (!role) return null;

      const { privileges } = req.body;

      if (privileges) {
        for (const feature of Object.keys(privileges)) {
          await RolePrivilege.update(
            { allowed: privileges[feature] === true },
            { where: { roleId: role.id, feature }, transaction: tx }
          );
        }
      }

      // Re-fetch with privileges included
      return Role.findByPk(role.id, {
        include: [{ model: RolePrivilege, as: 'privileges' }],
        transaction: tx,
      });
    });

    if (!updated) {
      return res.status(404).json({ error: 'Role not found' });
    }
    res.json(updated);
  } catch (error) {
    console.error('Error updating role privileges:', error);
    res.status(500).json({ error: 'Failed to update role privileges' });
  }
});

// DELETE /api/roles/:id — delete role
router.delete('/:id', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const role = await Role.findByPk(req.params.id, { transaction: tx });
      if (!role) return { code: 404, body: { error: 'Role not found' } };
      if (role.isSystem) return { code: 403, body: { error: 'Cannot delete system roles' } };
      await role.destroy({ transaction: tx });
      return { code: 204 };
    });

    if (outcome.code === 204) return res.status(204).send();
    return res.status(outcome.code).json(outcome.body);
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

module.exports = router;
