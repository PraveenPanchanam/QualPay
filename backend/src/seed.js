const path = require('path');
const { Employee, Shift, ShiftTemplate, Tenant, Role, RolePrivilege } = require('./models');

async function seed() {
  try {
    // Check if employees table already has data
    const employeeCount = await Employee.count();
    if (employeeCount > 0) {
      console.log(`Database already seeded (${employeeCount} employees found). Skipping.`);
      return;
    }

    console.log('Seeding database...');

    // Load seed data
    // Try Docker mount path first, then local development path
    let seedDataPath = path.resolve('/app/seed-data.json');
    const fs = require('fs');
    if (!fs.existsSync(seedDataPath)) {
      seedDataPath = path.resolve(__dirname, '..', '..', 'seed-data.json');
    }
    const seedData = JSON.parse(fs.readFileSync(seedDataPath, 'utf8'));

    // Seed employees
    console.log(`Seeding ${seedData.employees.length} employees...`);
    for (const emp of seedData.employees) {
      await Employee.create({
        id: emp.id,
        name: emp.name,
        rate: emp.rate,
        frequency: emp.frequency,
        type: emp.type,
        schedule: emp.schedule,
        department: emp.department,
        designation: emp.designation,
        email: emp.email,
        phone: emp.phone,
        hireDate: emp.hireDate,
        hourAllowance: emp.hourAllowance,
        active: emp.active,
        trackHours: emp.trackHours,
      });
    }
    console.log('Employees seeded.');

    // Seed shift templates
    console.log('Seeding shift templates...');
    for (const [dayType, templates] of Object.entries(seedData.shift_templates)) {
      for (const tmpl of templates) {
        await ShiftTemplate.create({
          dayType,
          label: tmpl.label,
          time: tmpl.time,
          hours: tmpl.hours,
          color: tmpl.color,
        });
      }
    }
    console.log('Shift templates seeded.');

    // Generate shifts from week_days and shift_templates, with pre-assignments
    console.log('Generating shifts from templates...');

    // Build assignment lookup: "day|label" -> employeeId
    const assignmentMap = {};
    if (seedData.shift_assignments) {
      for (const assignment of seedData.shift_assignments) {
        const key = `${assignment.day}|${assignment.label}`;
        assignmentMap[key] = assignment.employeeId;
      }
    }

    for (let i = 0; i < seedData.week_days.length; i++) {
      const dayInfo = seedData.week_days[i];

      // Skip closed days — no shifts generated
      if (dayInfo.type === 'closed') continue;

      const templates = seedData.shift_templates[dayInfo.type] || [];

      for (const tmpl of templates) {
        const key = `${dayInfo.name}|${tmpl.label}`;
        const assignedTo = assignmentMap[key] || null;

        await Shift.create({
          day: dayInfo.name,
          date: dayInfo.date,
          dayIndex: i,
          label: tmpl.label,
          time: tmpl.time,
          hours: tmpl.hours,
          color: tmpl.color,
          assignedTo,
          status: assignedTo ? 'taken' : 'open',
        });
      }
    }
    console.log('Shifts generated.');

    // Reset PostgreSQL sequences so new inserts get the right IDs
    const sequelize = require('./database');
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('employees', 'id'), (SELECT MAX(id) FROM employees));`);
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('shifts', 'id'), (SELECT MAX(id) FROM shifts));`);
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('shift_templates', 'id'), (SELECT MAX(id) FROM shift_templates));`);
    console.log('Sequences reset.');

    // --- Seed Tenant, Roles, Privileges, and Role Assignments ---

    // Create default tenant (idempotent)
    let tenant = await Tenant.findOne();
    if (!tenant) {
      tenant = await Tenant.create({ name: 'QualSharp Restaurant', businessType: 'restaurant' });
      console.log('Default tenant created.');
    } else {
      console.log('Tenant already exists. Skipping tenant seed.');
    }

    // Create system roles and privileges (idempotent)
    const roleCount = await Role.count();
    if (roleCount === 0) {
      const ALL_FEATURES = [
        'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports',
        'inventory', 'cost_analytics',
        'settings', 'inventory_settings',
        'emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave',
      ];

      const ROLE_CONFIGS = {
        Admin: ALL_FEATURES, // all 18
        Manager: ['dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports', 'inventory', 'cost_analytics', 'inventory_settings'], // 12
        'Head Chef': ['shifts', 'inventory'], // 2
        Staff: ['emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave'], // 6
      };

      for (const [roleName, allowedFeatures] of Object.entries(ROLE_CONFIGS)) {
        const role = await Role.create({ name: roleName, isSystem: true, tenantId: tenant.id });

        // Create a privilege entry for every feature (allowed true/false based on config)
        for (const feature of ALL_FEATURES) {
          await RolePrivilege.create({
            roleId: role.id,
            feature,
            allowed: allowedFeatures.includes(feature),
          });
        }
      }
      console.log('System roles and privileges seeded.');
    } else {
      console.log(`Roles already exist (${roleCount} found). Skipping role seed.`);
    }

    // Assign roles to existing employees
    const adminRole = await Role.findOne({ where: { name: 'Admin' } });
    const headChefRole = await Role.findOne({ where: { name: 'Head Chef' } });
    const staffRole = await Role.findOne({ where: { name: 'Staff' } });

    if (adminRole && headChefRole && staffRole) {
      // Employee 1 (Thanga — owner/admin)
      await Employee.update({ roleId: adminRole.id, tenantId: tenant.id }, { where: { id: 1 } });
      // Employees 2, 3, 4 (senior kitchen staff — Head Chef role)
      await Employee.update({ roleId: headChefRole.id, tenantId: tenant.id }, { where: { id: [2, 3, 4] } });
      // Employees 5-12 (remaining staff)
      await Employee.update({ roleId: staffRole.id, tenantId: tenant.id }, { where: { id: [5, 6, 7, 8, 9, 10, 11, 12] } });
      console.log('Employee role assignments updated.');
    }

    // Reset sequences for roles and role_privileges
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('tenants', 'id'), (SELECT MAX(id) FROM tenants));`);
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('roles', 'id'), (SELECT MAX(id) FROM roles));`);
    await sequelize.query(`SELECT setval(pg_get_serial_sequence('role_privileges', 'id'), (SELECT MAX(id) FROM role_privileges));`);
    console.log('Tenant/role sequences reset.');

    console.log('Database seeding complete.');
  } catch (error) {
    console.error('Error seeding database:', error);
    throw error;
  }
}

module.exports = seed;
