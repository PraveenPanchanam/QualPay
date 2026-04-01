const express = require('express');
const router = express.Router();
const { Employee, Role, RolePrivilege } = require('../models');

// POST /api/auth/login — simplified login returning role and privileges
router.post('/login', async (req, res) => {
  try {
    const { role, employeeId } = req.body;

    if (role === 'admin') {
      // Admin login: find the Admin role with its privileges
      const adminRole = await Role.findOne({
        where: { name: 'Admin' },
        include: [{ model: RolePrivilege, as: 'privileges' }],
      });

      if (!adminRole) {
        return res.status(404).json({ error: 'Admin role not found' });
      }

      // Build privileges map: { feature: boolean }
      const privileges = {};
      for (const priv of adminRole.privileges) {
        privileges[priv.feature] = priv.allowed;
      }

      return res.json({
        role: 'admin',
        roleName: 'Admin',
        roleId: adminRole.id,
        privileges,
        employee: null,
      });
    }

    if (role === 'employee') {
      // Employee login: require employeeId
      if (!employeeId) {
        return res.status(400).json({ error: 'employeeId is required for employee login' });
      }

      const employee = await Employee.findByPk(employeeId, {
        include: [{
          model: Role,
          as: 'role',
          include: [{ model: RolePrivilege, as: 'privileges' }],
        }],
      });

      if (!employee) {
        return res.status(404).json({ error: 'Employee not found' });
      }

      // Build privileges map from employee's role
      const privileges = {};
      if (employee.role && employee.role.privileges) {
        for (const priv of employee.role.privileges) {
          privileges[priv.feature] = priv.allowed;
        }
      }

      return res.json({
        role: 'employee',
        roleName: employee.role ? employee.role.name : null,
        roleId: employee.role ? employee.role.id : null,
        privileges,
        employee: {
          id: employee.id,
          name: employee.name,
          department: employee.department,
          designation: employee.designation,
          type: employee.type,
          rate: employee.rate,
          frequency: employee.frequency,
        },
      });
    }

    // Invalid role value
    return res.status(400).json({ error: 'Invalid role. Must be "admin" or "employee".' });
  } catch (error) {
    console.error('Error during login:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

module.exports = router;
