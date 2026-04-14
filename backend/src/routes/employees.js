const express = require('express');
const router = express.Router();
const { Employee, Shift, TimeEntry } = require('../models');
const { withTx } = require('../utils/withTx');

// GET /api/employees — list all employees
router.get('/', async (req, res) => {
  try {
    const where = {};
    if (req.query.active !== undefined) {
      where.active = req.query.active === 'true';
    }
    if (req.query.department) {
      where.department = req.query.department;
    }
    if (req.query.type) {
      where.type = req.query.type;
    }

    const employees = await withTx(req, (tx) =>
      Employee.findAll({
        where,
        order: [['id', 'ASC']],
        transaction: tx,
      })
    );
    res.json(employees);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// GET /api/employees/:id — get single employee
router.get('/:id', async (req, res) => {
  try {
    const employee = await withTx(req, (tx) =>
      Employee.findByPk(req.params.id, {
        include: [
          { model: Shift, as: 'shifts' },
          { model: TimeEntry, as: 'timeEntries' },
        ],
        transaction: tx,
      })
    );
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employee);
  } catch (error) {
    console.error('Error fetching employee:', error);
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// POST /api/employees — create new employee
router.post('/', async (req, res) => {
  try {
    const {
      name, rate, frequency, type, schedule, department,
      designation, email, phone, hireDate, hourAllowance,
      active, trackHours,
    } = req.body;

    const missing = [];
    if (!name || !name.trim()) missing.push('Full Name');
    if (rate === undefined || rate === null || rate === '') missing.push('Rate');
    if (!department) missing.push('Department');
    if (missing.length > 0) {
      return res.status(400).json({
        error: `Please fill in required fields: ${missing.join(', ')}`,
      });
    }

    const employee = await withTx(req, (tx) =>
      Employee.create(
        {
          name, rate, frequency, type, schedule, department,
          designation, email, phone, hireDate, hourAllowance,
          active: active !== undefined ? active : true,
          trackHours: trackHours !== undefined ? trackHours : false,
        },
        { transaction: tx }
      )
    );

    res.status(201).json(employee);
  } catch (error) {
    console.error('Error creating employee:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to create employee' });
  }
});

// PUT /api/employees/:id — update employee
router.put('/:id', async (req, res) => {
  try {
    const employee = await withTx(req, async (tx) => {
      const emp = await Employee.findByPk(req.params.id, { transaction: tx });
      if (!emp) return null;

      const allowedFields = [
        'name', 'rate', 'frequency', 'type', 'schedule', 'department',
        'designation', 'email', 'phone', 'hireDate', 'hourAllowance',
        'active', 'trackHours',
      ];

      const updates = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          updates[field] = req.body[field];
        }
      }

      await emp.update(updates, { transaction: tx });
      return emp;
    });

    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(employee);
  } catch (error) {
    console.error('Error updating employee:', error);
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({ error: error.message });
    }
    res.status(500).json({ error: 'Failed to update employee' });
  }
});

// DELETE /api/employees/:id — delete employee
router.delete('/:id', async (req, res) => {
  try {
    const deleted = await withTx(req, async (tx) => {
      const employee = await Employee.findByPk(req.params.id, { transaction: tx });
      if (!employee) return false;

      // Unassign any shifts assigned to this employee
      await Shift.update(
        { assignedTo: null, status: 'open' },
        { where: { assignedTo: employee.id }, transaction: tx }
      );

      await employee.destroy({ transaction: tx });
      return true;
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

module.exports = router;
