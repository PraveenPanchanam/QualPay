const express = require('express');
const router = express.Router();
const { Shift, Employee, TenantSetting, Tenant } = require('../models');
const { withTx } = require('../utils/withTx');
const { getOperatingHoursForNiche } = require('../constants/nicheOperatingHours');
const { buildShiftRowsForWeek, currentWeekStart } = require('../utils/shiftSeeder');

// GET /api/shifts — list all shifts
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.day) {
      where.day = req.query.day;
    }
    if (req.query.status) {
      where.status = req.query.status;
    }
    if (req.query.assignedTo) {
      where.assignedTo = req.query.assignedTo === 'null' ? null : parseInt(req.query.assignedTo, 10);
    }

    const shifts = await withTx(req, (tx) =>
      Shift.findAll({
        where,
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        order: [['dayIndex', 'ASC'], ['label', 'ASC']],
        transaction: tx,
      })
    );
    res.json(shifts);
  } catch (error) {
    console.error('Error fetching shifts:', error);
    res.status(500).json({ error: 'Failed to fetch shifts' });
  }
});

// GET /api/shifts/:id — get single shift
router.get('/:id', async (req, res) => {
  try {
    const shift = await withTx(req, (tx) =>
      Shift.findByPk(req.params.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      })
    );
    if (!shift) {
      return res.status(404).json({ error: 'Shift not found' });
    }
    res.json(shift);
  } catch (error) {
    console.error('Error fetching shift:', error);
    res.status(500).json({ error: 'Failed to fetch shift' });
  }
});

// POST /api/shifts — create new shift
router.post('/', async (req, res) => {
  try {
    const { day, date, dayIndex, label, time, hours, color, assignedTo, status } = req.body;

    if (!day || !date || dayIndex === undefined || !label || !time || hours === undefined) {
      return res.status(400).json({
        error: 'Missing required fields: day, date, dayIndex, label, time, hours',
      });
    }

    const outcome = await withTx(req, async (tx) => {
      // Validate employee exists if assignedTo is provided
      if (assignedTo) {
        const employee = await Employee.findByPk(assignedTo, { transaction: tx });
        if (!employee) {
          return { error: { code: 400, body: { error: 'Assigned employee not found' } } };
        }
      }

      const shift = await Shift.create(
        {
          day, date, dayIndex, label, time, hours, color,
          assignedTo: assignedTo || null,
          status: assignedTo ? 'taken' : (status || 'open'),
        },
        { transaction: tx }
      );

      const result = await Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) {
      return res.status(outcome.error.code).json(outcome.error.body);
    }
    res.status(201).json(outcome.result);
  } catch (error) {
    console.error('Error creating shift:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create shift' });
  }
});

// PUT /api/shifts/:id — update shift
router.put('/:id', async (req, res) => {
  try {
    const result = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return null;

      const allowedFields = ['day', 'date', 'dayIndex', 'label', 'time', 'hours', 'color', 'assignedTo', 'status'];
      const updates = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      await shift.update(updates, { transaction: tx });
      return Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
    });
    if (!result) {
      return res.status(404).json({ error: 'Shift not found' });
    }
    res.json(result);
  } catch (error) {
    console.error('Error updating shift:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update shift' });
  }
});

// DELETE /api/shifts/:id — delete shift
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return false;
      await shift.destroy({ transaction: tx });
      return true;
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Shift not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting shift:', error);
    res.status(500).json({ error: 'Failed to delete shift' });
  }
});

// PUT /api/shifts/:id/assign — assign an employee to a shift
router.put('/:id/assign', async (req, res) => {
  try {
    const { employeeId } = req.body;
    if (!employeeId) {
      return res.status(400).json({ error: 'employeeId is required' });
    }

    const outcome = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return { error: { code: 404, body: { error: 'Shift not found' } } };

      const employee = await Employee.findByPk(employeeId, { transaction: tx });
      if (!employee) return { error: { code: 404, body: { error: 'Employee not found' } } };

      if (shift.assignedTo && shift.assignedTo !== employeeId) {
        return { error: { code: 409, body: { error: 'Shift is already assigned to another employee' } } };
      }

      await shift.update({ assignedTo: employeeId, status: 'taken' }, { transaction: tx });
      const result = await Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error assigning shift:', error);
    res.status(500).json({ error: 'Failed to assign shift' });
  }
});

// PUT /api/shifts/:id/drop — unassign employee from shift
router.put('/:id/drop', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return { error: { code: 404, body: { error: 'Shift not found' } } };

      if (!shift.assignedTo) {
        return { error: { code: 400, body: { error: 'Shift is not assigned to anyone' } } };
      }

      await shift.update({ assignedTo: null, status: 'open' }, { transaction: tx });
      const result = await Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error dropping shift:', error);
    res.status(500).json({ error: 'Failed to drop shift' });
  }
});

// PUT /api/shifts/:id/approve — approve a pending shift
router.put('/:id/approve', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return { error: { code: 404, body: { error: 'Shift not found' } } };

      if (shift.status !== 'pending_approval') {
        return { error: { code: 400, body: { error: 'Shift is not pending approval' } } };
      }

      await shift.update({ status: 'taken' }, { transaction: tx });
      const result = await Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error approving shift:', error);
    res.status(500).json({ error: 'Failed to approve shift' });
  }
});

// PUT /api/shifts/:id/reject — reject a pending shift
router.put('/:id/reject', async (req, res) => {
  try {
    const outcome = await withTx(req, async (tx) => {
      const shift = await Shift.findByPk(req.params.id, { transaction: tx });
      if (!shift) return { error: { code: 404, body: { error: 'Shift not found' } } };

      if (shift.status !== 'pending_approval') {
        return { error: { code: 400, body: { error: 'Shift is not pending approval' } } };
      }

      await shift.update({ assignedTo: null, status: 'open' }, { transaction: tx });
      const result = await Shift.findByPk(shift.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.json(outcome.result);
  } catch (error) {
    console.error('Error rejecting shift:', error);
    res.status(500).json({ error: 'Failed to reject shift' });
  }
});

// POST /api/shifts/regenerate-from-hours — wipe all shifts for the current
// week and create a fresh Full Day shift per open day using the tenant's
// operating_hours. Preserves nothing by default; the intent is "give me a
// clean schedule that matches my opening times."
//
// Body (all optional):
//   { weekOf: "YYYY-MM-DD" }  // anchor day; defaults to today
//   { splitIntoShifts: true } // create Morning + Evening instead of Full Day
router.post('/regenerate-from-hours', async (req, res) => {
  try {
    const { weekOf, splitIntoShifts } = req.body || {};
    const reference = weekOf ? new Date(weekOf + 'T12:00:00Z') : new Date();
    if (Number.isNaN(reference.getTime())) {
      return res.status(400).json({ error: 'weekOf must be YYYY-MM-DD' });
    }

    // Read operating hours from the active tenant's schema.
    const hours = await withTx(req, async (tx) => {
      const row = await TenantSetting.findOne({
        where: { key: 'operating_hours' },
        transaction: tx,
      });
      if (row && row.value) {
        try { return JSON.parse(row.value); } catch (_) { /* fall through */ }
      }
      // Auto-seed from the tenant's niche if no setting exists yet.
      const tenantRow = await Tenant.findByPk(req.auth.tenantId);
      return getOperatingHoursForNiche(tenantRow ? tenantRow.businessType : null);
    });

    const rows = buildShiftRowsForWeek(hours, { reference, splitIntoShifts });
    const created = await withTx(req, async (tx) => {
      // Wipe EVERY shift in this tenant. Regenerate's contract is "start
      // fresh" — old shifts from prior weeks (especially seeded legacy
      // data) would otherwise linger and confuse the list view. If the
      // caller wants to preserve history, they should export first.
      await Shift.destroy({ where: {}, truncate: false, transaction: tx });
      if (rows.length > 0) {
        await Shift.bulkCreate(rows, { transaction: tx });
      }
      return rows.length;
    });

    res.json({
      weekStart: currentWeekStart(reference).toISOString().slice(0, 10),
      created,
    });
  } catch (error) {
    console.error('Error regenerating shifts:', error);
    res.status(500).json({ error: 'Failed to regenerate shifts' });
  }
});

module.exports = router;
