const express = require('express');
const router = express.Router();
const { TimeEntry, Employee } = require('../models');
const { withTx } = require('../utils/withTx');

// GET /api/time-entries — list all time entries, optionally filtered by employeeId
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.employeeId) {
      where.employeeId = parseInt(req.query.employeeId, 10);
    }
    if (req.query.status) {
      where.status = req.query.status;
    }
    if (req.query.date) {
      where.date = req.query.date;
    }

    const timeEntries = await withTx(req, (tx) =>
      TimeEntry.findAll({
        where,
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        order: [['date', 'DESC'], ['clockIn', 'DESC']],
        transaction: tx,
      })
    );
    res.json(timeEntries);
  } catch (error) {
    console.error('Error fetching time entries:', error);
    res.status(500).json({ error: 'Failed to fetch time entries' });
  }
});

// GET /api/time-entries/:id — get single time entry
router.get('/:id', async (req, res) => {
  try {
    const entry = await withTx(req, (tx) =>
      TimeEntry.findByPk(req.params.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      })
    );
    if (!entry) {
      return res.status(404).json({ error: 'Time entry not found' });
    }
    res.json(entry);
  } catch (error) {
    console.error('Error fetching time entry:', error);
    res.status(500).json({ error: 'Failed to fetch time entry' });
  }
});

// POST /api/time-entries — create new time entry
router.post('/', async (req, res) => {
  try {
    const { employeeId, date, clockIn, clockOut, hours, status } = req.body;

    if (!employeeId || !date) {
      return res.status(400).json({ error: 'Missing required fields: employeeId, date' });
    }

    const outcome = await withTx(req, async (tx) => {
      // Validate employee exists
      const employee = await Employee.findByPk(employeeId, { transaction: tx });
      if (!employee) {
        return { error: { code: 404, body: { error: 'Employee not found' } } };
      }

      // Compute hours from clockIn/clockOut if not provided
      let computedHours = hours;
      if (!computedHours && clockIn && clockOut) {
        const diff = new Date(clockOut) - new Date(clockIn);
        computedHours = Math.round((diff / (1000 * 60 * 60)) * 100) / 100;
      }

      const entry = await TimeEntry.create(
        {
          employeeId,
          date,
          clockIn: clockIn || null,
          clockOut: clockOut || null,
          hours: computedHours || null,
          status: status || 'pending',
        },
        { transaction: tx }
      );

      const result = await TimeEntry.findByPk(entry.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
      return { result };
    });

    if (outcome.error) return res.status(outcome.error.code).json(outcome.error.body);
    res.status(201).json(outcome.result);
  } catch (error) {
    console.error('Error creating time entry:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create time entry' });
  }
});

// PUT /api/time-entries/:id — update time entry
router.put('/:id', async (req, res) => {
  try {
    const result = await withTx(req, async (tx) => {
      const entry = await TimeEntry.findByPk(req.params.id, { transaction: tx });
      if (!entry) return null;

      const allowedFields = ['employeeId', 'date', 'clockIn', 'clockOut', 'hours', 'status'];
      const updates = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      // Recompute hours if clockIn/clockOut changed and hours not explicitly set
      if ((updates.clockIn || updates.clockOut) && updates.hours === undefined) {
        const clockIn = updates.clockIn || entry.clockIn;
        const clockOut = updates.clockOut || entry.clockOut;
        if (clockIn && clockOut) {
          const diff = new Date(clockOut) - new Date(clockIn);
          updates.hours = Math.round((diff / (1000 * 60 * 60)) * 100) / 100;
        }
      }

      await entry.update(updates, { transaction: tx });
      return TimeEntry.findByPk(entry.id, {
        include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'department', 'designation'] }],
        transaction: tx,
      });
    });

    if (!result) {
      return res.status(404).json({ error: 'Time entry not found' });
    }
    res.json(result);
  } catch (error) {
    console.error('Error updating time entry:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update time entry' });
  }
});

// DELETE /api/time-entries/:id — delete time entry
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await withTx(req, async (tx) => {
      const entry = await TimeEntry.findByPk(req.params.id, { transaction: tx });
      if (!entry) return false;
      await entry.destroy({ transaction: tx });
      return true;
    });
    if (!deleted) {
      return res.status(404).json({ error: 'Time entry not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting time entry:', error);
    res.status(500).json({ error: 'Failed to delete time entry' });
  }
});

module.exports = router;
