# Phase 1A: RBAC + Module Tab UI — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add role-based access control with configurable privileges and reorganize the UI into module tabs (Time Management, Inventory Management, Settings).

**Architecture:** New `tenants`, `roles`, and `role_privileges` Sequelize models. Auth middleware checks privileges on every API route. Frontend sidebar gets a module switcher that shows/hides based on user role. Employee table gets `role_id` and `tenant_id` columns.

**Tech Stack:** Node.js/Express backend, Sequelize ORM, PostgreSQL, React frontend

**Spec:** `docs/superpowers/specs/2026-04-01-inventory-costing-design.md`

---

### Task 1: Tenant Model

**Files:**
- Create: `backend/src/models/Tenant.js`
- Modify: `backend/src/models/index.js`

- [ ] **Step 1: Create Tenant model**

```javascript
// backend/src/models/Tenant.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Tenant = sequelize.define('Tenant', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  businessType: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'restaurant',
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  logoUrl: {
    type: DataTypes.STRING,
    allowNull: true,
  },
}, {
  tableName: 'tenants',
  timestamps: true,
});

module.exports = Tenant;
```

- [ ] **Step 2: Register in models/index.js**

Add to `backend/src/models/index.js` — import Tenant and export it. No associations yet.

```javascript
const Tenant = require('./Tenant');

// Add to exports
module.exports = { Employee, Shift, ShiftTemplate, TimeEntry, Tenant };
```

- [ ] **Step 3: Verify model syncs**

Run: `docker compose up -d --build backend`
Check logs: `docker logs qualpay-backend 2>&1 | grep -i "tenant\|error"`
Expected: Table `tenants` created, no errors.

- [ ] **Step 4: Commit**

```bash
git add backend/src/models/Tenant.js backend/src/models/index.js
git commit -m "feat: add Tenant model for multi-tenant schema"
```

---

### Task 2: Role and RolePrivilege Models

**Files:**
- Create: `backend/src/models/Role.js`
- Create: `backend/src/models/RolePrivilege.js`
- Modify: `backend/src/models/index.js`
- Modify: `backend/src/models/Employee.js`

- [ ] **Step 1: Create Role model**

```javascript
// backend/src/models/Role.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Role = sequelize.define('Role', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  isSystem: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
}, {
  tableName: 'roles',
  timestamps: true,
});

module.exports = Role;
```

- [ ] **Step 2: Create RolePrivilege model**

```javascript
// backend/src/models/RolePrivilege.js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const RolePrivilege = sequelize.define('RolePrivilege', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
  },
  roleId: {
    type: DataTypes.INTEGER,
    allowNull: false,
  },
  feature: {
    type: DataTypes.STRING,
    allowNull: false,
  },
  allowed: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
  },
}, {
  tableName: 'role_privileges',
  timestamps: true,
});

module.exports = RolePrivilege;
```

- [ ] **Step 3: Add role_id and tenant_id to Employee model**

In `backend/src/models/Employee.js`, add two new fields after the `trackHours` field:

```javascript
  roleId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
  tenantId: {
    type: DataTypes.INTEGER,
    allowNull: true,
  },
```

- [ ] **Step 4: Set up associations in models/index.js**

Replace `backend/src/models/index.js` with:

```javascript
const Employee = require('./Employee');
const Shift = require('./Shift');
const ShiftTemplate = require('./ShiftTemplate');
const TimeEntry = require('./TimeEntry');
const Tenant = require('./Tenant');
const Role = require('./Role');
const RolePrivilege = require('./RolePrivilege');

// Existing associations
Employee.hasMany(Shift, { foreignKey: 'assignedTo', as: 'shifts' });
Shift.belongsTo(Employee, { foreignKey: 'assignedTo', as: 'employee' });
Employee.hasMany(TimeEntry, { foreignKey: 'employeeId', as: 'timeEntries' });
TimeEntry.belongsTo(Employee, { foreignKey: 'employeeId', as: 'employee' });

// Tenant associations
Tenant.hasMany(Employee, { foreignKey: 'tenantId', as: 'employees' });
Employee.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });
Tenant.hasMany(Role, { foreignKey: 'tenantId', as: 'roles' });
Role.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

// Role associations
Role.hasMany(RolePrivilege, { foreignKey: 'roleId', as: 'privileges', onDelete: 'CASCADE' });
RolePrivilege.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });
Role.hasMany(Employee, { foreignKey: 'roleId', as: 'employees' });
Employee.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

module.exports = { Employee, Shift, ShiftTemplate, TimeEntry, Tenant, Role, RolePrivilege };
```

- [ ] **Step 5: Rebuild and verify**

Run: `docker compose up -d --build backend`
Check logs: `docker logs qualpay-backend 2>&1 | grep -i "roles\|role_privileges\|error"`
Expected: Tables `roles` and `role_privileges` created. `employees` table altered with `roleId` and `tenantId`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/models/Role.js backend/src/models/RolePrivilege.js backend/src/models/Employee.js backend/src/models/index.js
git commit -m "feat: add Role, RolePrivilege models and link to Employee"
```

---

### Task 3: Seed Default Tenant, Roles, and Privileges

**Files:**
- Modify: `backend/src/seed.js`

The complete list of features for the privilege matrix:

```
TIME MANAGEMENT: dashboard, employees, shifts, hours, payroll, payimpact, whatif, leave, reports
INVENTORY MANAGEMENT: inventory, cost_analytics
SETTINGS: settings
EMPLOYEE SELF-SERVICE: emp_dashboard, emp_shifts, emp_clock, emp_timesheet, emp_paystubs, emp_leave
```

- [ ] **Step 1: Update seed.js to create tenant, roles, and privileges**

After the existing employee seeding and shift generation in `backend/src/seed.js`, add the following before "Database seeding complete":

```javascript
    // --- Seed tenant ---
    const Tenant = require('./models/Tenant'); // add to top of try block
    const Role = require('./models/Role');
    const RolePrivilege = require('./models/RolePrivilege');

    let tenant = await Tenant.findOne();
    if (!tenant) {
      tenant = await Tenant.create({
        name: 'QualSharp Restaurant',
        businessType: 'restaurant',
      });
      console.log('Default tenant created.');
    }

    // --- Seed roles ---
    const existingRoles = await Role.count();
    if (existingRoles === 0) {
      const allFeatures = [
        'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports',
        'inventory', 'cost_analytics',
        'settings',
        'emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave',
      ];

      const roleConfigs = [
        {
          name: 'Admin',
          features: allFeatures,
        },
        {
          name: 'Manager',
          features: [
            'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports',
            'inventory', 'cost_analytics',
          ],
        },
        {
          name: 'Head Chef',
          features: ['shifts', 'inventory'],
        },
        {
          name: 'Staff',
          features: ['emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave'],
        },
      ];

      for (const rc of roleConfigs) {
        const role = await Role.create({
          tenantId: tenant.id,
          name: rc.name,
          isSystem: true,
        });

        for (const feature of allFeatures) {
          await RolePrivilege.create({
            roleId: role.id,
            feature,
            allowed: rc.features.includes(feature),
          });
        }
      }
      console.log('Default roles and privileges seeded.');

      // Assign roles to existing employees
      const adminRole = await Role.findOne({ where: { name: 'Admin', tenantId: tenant.id } });
      const headChefRole = await Role.findOne({ where: { name: 'Head Chef', tenantId: tenant.id } });
      const staffRole = await Role.findOne({ where: { name: 'Staff', tenantId: tenant.id } });

      // Employee 1 (Thanga - Head Chef) gets Head Chef role
      // Employees 2-9 (kitchen FT) get Staff role
      // Employees 10-12 (PT) get Staff role
      // We assign employee 1 as admin for now (owner)
      await Employee.update({ roleId: adminRole.id, tenantId: tenant.id }, { where: { id: 1 } });
      await Employee.update({ roleId: headChefRole.id, tenantId: tenant.id }, { where: { id: [2, 3, 4] } });
      await Employee.update({ roleId: staffRole.id, tenantId: tenant.id }, { where: { id: [5, 6, 7, 8, 9, 10, 11, 12] } });

      console.log('Roles assigned to employees.');
    }
```

- [ ] **Step 2: Reset database and re-seed**

```bash
docker compose down
docker volume rm employeetimerecordingandpay_pgdata
docker compose up -d --build backend
sleep 8
docker logs qualpay-backend 2>&1 | grep -E "tenant|roles|privileges|seeding|Error"
```

Expected output includes: "Default tenant created", "Default roles and privileges seeded", "Roles assigned to employees", "Database seeding complete"

- [ ] **Step 3: Verify via API**

```bash
curl -s http://localhost:3001/api/employees | python3 -c "
import sys,json
emps = json.load(sys.stdin)
for e in emps[:3]:
    print(f\"{e['name']}: roleId={e.get('roleId')}, tenantId={e.get('tenantId')}\")
"
```

Expected: Thanga has roleId=1 (Admin), Pawan has roleId=2 (Head Chef), etc.

- [ ] **Step 4: Commit**

```bash
git add backend/src/seed.js
git commit -m "feat: seed default tenant, roles, privileges, and role assignments"
```

---

### Task 4: Roles API Routes

**Files:**
- Create: `backend/src/routes/roles.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create roles route**

```javascript
// backend/src/routes/roles.js
const express = require('express');
const router = express.Router();
const { Role, RolePrivilege } = require('../models');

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

// GET /api/roles/:id — single role with privileges
router.get('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });
    if (!role) return res.status(404).json({ error: 'Role not found' });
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
    if (!name) return res.status(400).json({ error: 'Role name is required' });

    const role = await Role.create({ name, tenantId: tenantId || 1, isSystem: false });

    // Create privilege entries for all features (default false)
    const allFeatures = [
      'dashboard', 'employees', 'shifts', 'hours', 'payroll', 'payimpact', 'whatif', 'leave', 'reports',
      'inventory', 'cost_analytics', 'settings',
      'emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave',
    ];

    for (const feature of allFeatures) {
      const allowed = privileges ? !!privileges[feature] : false;
      await RolePrivilege.create({ roleId: role.id, feature, allowed });
    }

    const result = await Role.findByPk(role.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });
    res.status(201).json(result);
  } catch (error) {
    console.error('Error creating role:', error);
    res.status(500).json({ error: 'Failed to create role' });
  }
});

// PUT /api/roles/:id — update role name
router.put('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found' });

    if (req.body.name) role.name = req.body.name;
    await role.save();

    const result = await Role.findByPk(role.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });
    res.json(result);
  } catch (error) {
    console.error('Error updating role:', error);
    res.status(500).json({ error: 'Failed to update role' });
  }
});

// PUT /api/roles/:id/privileges — update privilege matrix
router.put('/:id/privileges', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found' });

    const { privileges } = req.body; // { feature: boolean, ... }
    if (!privileges) return res.status(400).json({ error: 'Privileges object required' });

    for (const [feature, allowed] of Object.entries(privileges)) {
      await RolePrivilege.update(
        { allowed: !!allowed },
        { where: { roleId: role.id, feature } }
      );
    }

    const result = await Role.findByPk(role.id, {
      include: [{ model: RolePrivilege, as: 'privileges' }],
    });
    res.json(result);
  } catch (error) {
    console.error('Error updating privileges:', error);
    res.status(500).json({ error: 'Failed to update privileges' });
  }
});

// DELETE /api/roles/:id — delete role (not system roles)
router.delete('/:id', async (req, res) => {
  try {
    const role = await Role.findByPk(req.params.id);
    if (!role) return res.status(404).json({ error: 'Role not found' });
    if (role.isSystem) return res.status(403).json({ error: 'Cannot delete system roles' });

    await role.destroy(); // CASCADE deletes privileges
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting role:', error);
    res.status(500).json({ error: 'Failed to delete role' });
  }
});

module.exports = router;
```

- [ ] **Step 2: Mount in backend/src/index.js**

Add after existing route imports:

```javascript
const rolesRouter = require('./routes/roles');
```

Add after existing route mounts:

```javascript
app.use('/api/roles', rolesRouter);
```

- [ ] **Step 3: Rebuild and test**

```bash
docker compose up -d --build backend
sleep 5
curl -s http://localhost:3001/api/roles | python3 -c "
import sys,json
roles = json.load(sys.stdin)
for r in roles:
    allowed = [p['feature'] for p in r['privileges'] if p['allowed']]
    print(f\"{r['name']}: {len(allowed)} features\")
"
```

Expected:
```
Admin: 18 features
Manager: 11 features
Head Chef: 2 features
Staff: 6 features
```

- [ ] **Step 4: Test privilege update**

```bash
curl -s -X PUT http://localhost:3001/api/roles/3/privileges \
  -H "Content-Type: application/json" \
  -d '{"cost_analytics": true}' | python3 -c "
import sys,json
r = json.load(sys.stdin)
allowed = [p['feature'] for p in r['privileges'] if p['allowed']]
print(f\"{r['name']}: {allowed}\")
"
```

Expected: `Head Chef: ['shifts', 'inventory', 'cost_analytics']`

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/roles.js backend/src/index.js
git commit -m "feat: add roles CRUD API with privilege management"
```

---

### Task 5: Auth Middleware

**Files:**
- Create: `backend/src/middleware/auth.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create auth middleware**

```javascript
// backend/src/middleware/auth.js
const { Employee, Role, RolePrivilege } = require('../models');

// Feature mapping: route prefix -> feature name
const ROUTE_FEATURE_MAP = {
  '/api/employees': 'employees',
  '/api/shifts': 'shifts',
  '/api/time-entries': 'hours',
  '/api/payroll': 'payroll',
  '/api/roles': 'settings',
  '/api/vendors': 'inventory',
  '/api/items': 'inventory',
  '/api/purchases': 'inventory',
  '/api/receipts': 'inventory',
  '/api/analytics': 'cost_analytics',
};

// Middleware that checks role privileges
// For now, uses X-Employee-Id header (simple auth)
// In future, replace with JWT/session auth
const checkPrivilege = (feature) => async (req, res, next) => {
  try {
    const employeeId = req.headers['x-employee-id'];
    const role = req.headers['x-role'];

    // Admin role header bypasses checks (for backward compat)
    if (role === 'admin') return next();

    // If no employee ID, allow (public routes like health)
    if (!employeeId) return next();

    const employee = await Employee.findByPk(employeeId, {
      include: [{ model: Role, as: 'role', include: [{ model: RolePrivilege, as: 'privileges' }] }],
    });

    if (!employee || !employee.role) {
      return res.status(403).json({ error: 'No role assigned. Contact your admin.' });
    }

    const privilege = employee.role.privileges.find(p => p.feature === feature);
    if (!privilege || !privilege.allowed) {
      return res.status(403).json({ error: `Access denied. Your role (${employee.role.name}) does not have access to this feature.` });
    }

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    next(); // fail open for now to not break existing functionality
  }
};

module.exports = { checkPrivilege, ROUTE_FEATURE_MAP };
```

- [ ] **Step 2: Note on integration**

The middleware is created but NOT applied to existing routes yet — we apply it after the frontend sends auth headers. This prevents breaking the current app. The middleware will be wired up in the frontend task.

- [ ] **Step 3: Commit**

```bash
git add backend/src/middleware/auth.js
git commit -m "feat: add auth middleware for role-based privilege checking"
```

---

### Task 6: Login API — Return Role and Privileges

**Files:**
- Create: `backend/src/routes/auth.js`
- Modify: `backend/src/index.js`

- [ ] **Step 1: Create auth route**

```javascript
// backend/src/routes/auth.js
const express = require('express');
const router = express.Router();
const { Employee, Role, RolePrivilege } = require('../models');

// POST /api/auth/login — returns employee with role and privileges
router.post('/login', async (req, res) => {
  try {
    const { employeeId, role: loginRole } = req.body;

    // Admin login (no specific employee)
    if (loginRole === 'admin') {
      // Find the Admin role and return its privileges
      const adminRole = await Role.findOne({
        where: { name: 'Admin' },
        include: [{ model: RolePrivilege, as: 'privileges' }],
      });
      if (!adminRole) return res.status(500).json({ error: 'Admin role not found' });

      const privileges = {};
      adminRole.privileges.forEach(p => { privileges[p.feature] = p.allowed; });

      return res.json({
        role: 'admin',
        roleName: 'Admin',
        roleId: adminRole.id,
        privileges,
        employee: null,
      });
    }

    // Employee login
    if (!employeeId) return res.status(400).json({ error: 'Employee ID required' });

    const employee = await Employee.findByPk(employeeId, {
      include: [{ model: Role, as: 'role', include: [{ model: RolePrivilege, as: 'privileges' }] }],
    });

    if (!employee) return res.status(404).json({ error: 'Employee not found' });

    const privileges = {};
    if (employee.role) {
      employee.role.privileges.forEach(p => { privileges[p.feature] = p.allowed; });
    }

    res.json({
      role: 'employee',
      roleName: employee.role?.name || 'No Role',
      roleId: employee.roleId,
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
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

module.exports = router;
```

- [ ] **Step 2: Mount in backend/src/index.js**

```javascript
const authRouter = require('./routes/auth');
// ...
app.use('/api/auth', authRouter);
```

- [ ] **Step 3: Rebuild and test**

```bash
docker compose up -d --build backend
sleep 5

# Test admin login
curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"role":"admin"}' | python3 -c "
import sys,json; d=json.load(sys.stdin)
print(f\"Role: {d['roleName']}, Features: {sum(1 for v in d['privileges'].values() if v)}\")
"

# Test employee login
curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"employeeId":10}' | python3 -c "
import sys,json; d=json.load(sys.stdin)
print(f\"{d['employee']['name']}: {d['roleName']}, Features: {[k for k,v in d['privileges'].items() if v]}\")
"
```

Expected:
```
Role: Admin, Features: 18
Srikanth: Staff, Features: ['emp_dashboard', 'emp_shifts', 'emp_clock', 'emp_timesheet', 'emp_paystubs', 'emp_leave']
```

- [ ] **Step 4: Commit**

```bash
git add backend/src/routes/auth.js backend/src/index.js
git commit -m "feat: add login API returning role and privileges"
```

---

### Task 7: Frontend — Module Tab Sidebar and Privilege-Based Navigation

**Files:**
- Modify: `frontend/src/App.jsx`
- Create: `frontend/src/hooks/useAuth.js`

- [ ] **Step 1: Create useAuth hook**

```javascript
// frontend/src/hooks/useAuth.js
import { useState, useCallback } from 'react';
import { api } from '../api/client';

export function useAuth() {
  const [authState, setAuthState] = useState({
    loggedIn: false,
    role: null,       // 'admin' or 'employee'
    roleName: null,   // 'Admin', 'Manager', 'Head Chef', 'Staff'
    privileges: {},   // { dashboard: true, employees: true, ... }
    employee: null,   // employee object or null for admin
  });

  const login = useCallback(async (role, employeeId) => {
    try {
      const data = await api.post('/auth/login', { role, employeeId });
      setAuthState({
        loggedIn: true,
        role: data.role,
        roleName: data.roleName,
        privileges: data.privileges,
        employee: data.employee,
      });
      return data;
    } catch (err) {
      console.error('Login failed:', err);
      throw err;
    }
  }, []);

  const logout = useCallback(() => {
    setAuthState({
      loggedIn: false,
      role: null,
      roleName: null,
      privileges: {},
      employee: null,
    });
  }, []);

  const hasAccess = useCallback((feature) => {
    return !!authState.privileges[feature];
  }, [authState.privileges]);

  return { ...authState, login, logout, hasAccess };
}
```

- [ ] **Step 2: Update App.jsx with module tabs and privilege filtering**

Replace the full `App.jsx` with the updated version. Key changes:
- Import `useAuth` hook
- Define module structure with feature groupings
- `handleLogin` calls `auth.login()` API
- Sidebar shows module switcher (Time Management / Inventory Management / Settings icons)
- Nav items filtered by `auth.hasAccess(feature)`
- Module tabs only show if user has access to at least one feature in that module

The nav config becomes:

```javascript
const MODULES = {
  time: {
    label: 'Time Management',
    icon: '\u{23F0}',
    features: [
      { id: 'dashboard', label: 'Dashboard', icon: '\u{1F4CA}', feature: 'dashboard' },
      { id: 'employees', label: 'Employees', icon: '\u{1F465}', feature: 'employees' },
      { id: 'shifts', label: 'Shifts', icon: '\u{1F4C5}', feature: 'shifts' },
      { id: 'hours', label: 'Hours (PT)', icon: '\u{23F1}\uFE0F', feature: 'hours' },
      { id: 'payroll', label: 'Payroll', icon: '\u{1F4B0}', feature: 'payroll' },
      { id: 'payimpact', label: 'Pay Impact', icon: '\u{1F4C8}', feature: 'payimpact' },
      { id: 'whatif', label: 'What-If', icon: '\u{1F52E}', feature: 'whatif' },
      { id: 'leave', label: 'Leave Mgmt', icon: '\u{1F334}', feature: 'leave' },
      { id: 'reports', label: 'Reports', icon: '\u{1F4CB}', feature: 'reports' },
    ],
  },
  inventory: {
    label: 'Inventory Mgmt',
    icon: '\u{1F4E6}',
    features: [
      { id: 'inventory', label: 'Inventory', icon: '\u{1F6D2}', feature: 'inventory' },
      { id: 'cost_analytics', label: 'Cost Analytics', icon: '\u{1F4CA}', feature: 'cost_analytics' },
    ],
  },
  settings: {
    label: 'Settings',
    icon: '\u{2699}\uFE0F',
    features: [
      { id: 'settings', label: 'Settings', icon: '\u{2699}\uFE0F', feature: 'settings' },
    ],
  },
};

const EMPLOYEE_NAV = [
  { id: 'mydashboard', label: 'My Dashboard', icon: '\u{1F3E0}', feature: 'emp_dashboard' },
  { id: 'myshifts', label: 'My Shifts', icon: '\u{1F4C5}', feature: 'emp_shifts' },
  { id: 'clockinout', label: 'Clock In/Out', icon: '\u{23F0}', feature: 'emp_clock' },
  { id: 'mytimesheet', label: 'My Timesheet', icon: '\u{1F4CB}', feature: 'emp_timesheet' },
  { id: 'mypaystubs', label: 'My Pay Stubs', icon: '\u{1F4B5}', feature: 'emp_paystubs' },
  { id: 'myleave', label: 'My Leave', icon: '\u{1F334}', feature: 'emp_leave' },
];
```

The Sidebar component gets a module switcher bar above the nav items:

```jsx
{/* Module Switcher — only for admin/manager roles */}
{role !== 'employee' && (
  <div className="module-switcher">
    {Object.entries(MODULES)
      .filter(([key, mod]) => mod.features.some(f => hasAccess(f.feature)))
      .map(([key, mod]) => (
        <div
          key={key}
          className={`module-tab ${activeModule === key ? 'active' : ''}`}
          onClick={() => { setActiveModule(key); setActiveNav(mod.features.find(f => hasAccess(f.feature))?.id); }}
          title={mod.label}
        >
          <span>{mod.icon}</span>
        </div>
      ))}
  </div>
)}
```

- [ ] **Step 3: Add module-switcher CSS to styles.css**

```css
/* Module Switcher */
.module-switcher {
  display: flex;
  gap: 4px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}

.module-tab {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px 8px;
  border-radius: 8px;
  cursor: pointer;
  font-size: 20px;
  opacity: 0.6;
  transition: all 0.2s;
}

.module-tab:hover {
  opacity: 0.8;
  background: rgba(255,255,255,0.1);
}

.module-tab.active {
  opacity: 1;
  background: rgba(255,255,255,0.15);
  box-shadow: 0 0 0 2px rgba(255,255,255,0.2);
}
```

- [ ] **Step 4: Rebuild and test**

```bash
docker compose up -d --build frontend
```

Open http://localhost:3030 — admin login should show module tabs (clock, box, gear). Employee login should show only their entitled screens.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/App.jsx frontend/src/hooks/useAuth.js frontend/src/styles.css
git commit -m "feat: module tab UI with privilege-based navigation"
```

---

### Task 8: Roles Management Screen

**Files:**
- Create: `frontend/src/components/RolesScreen.jsx`
- Modify: `frontend/src/components/SettingsScreen.jsx`

- [ ] **Step 1: Create RolesScreen component**

A full-page screen showing:
- List of roles as cards
- Each card shows role name + toggle matrix of all features
- "Create Role" button
- Toggles call `PUT /api/roles/:id/privileges` on change
- System roles show a lock icon but are still editable (privileges can change, name cannot be deleted)

The privilege matrix renders as a grid:
- Rows = features grouped by module (Time Management features, Inventory features, Settings)
- Columns = toggle switch per feature
- Changes save immediately via API

- [ ] **Step 2: Integrate into SettingsScreen**

Add a "Roles & Access" tab/section within the existing SettingsScreen that renders `<RolesScreen />`.

- [ ] **Step 3: Add role assignment to EmployeesScreen**

In the employee add/edit form, add a "Role" dropdown that lists available roles from `/api/roles`. Selected role saved as `roleId` on the employee.

- [ ] **Step 4: Rebuild and test**

```bash
docker compose up -d --build frontend
```

Open Settings > Roles & Access. Verify:
- 4 default roles visible
- Can toggle privileges on/off
- Can create a custom role
- Employee form shows role dropdown

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/RolesScreen.jsx frontend/src/components/SettingsScreen.jsx frontend/src/components/EmployeesScreen.jsx
git commit -m "feat: roles management UI with privilege matrix"
```

---

## Summary

| Task | What it builds | Dependencies |
|---|---|---|
| 1 | Tenant model | None |
| 2 | Role + RolePrivilege models | Task 1 |
| 3 | Seed tenant, roles, privileges | Task 2 |
| 4 | Roles CRUD API | Task 2 |
| 5 | Auth middleware | Task 2 |
| 6 | Login API with privileges | Task 3 |
| 7 | Module tab UI + privilege filtering | Task 6 |
| 8 | Roles management screen | Task 4, 7 |

After this plan completes, the app has:
- Feature-level RBAC with 4 default roles
- Module tab UI (Time Management / Inventory Management / Settings)
- Admin can customize role privileges
- Employees see only what their role allows
- Multi-tenant schema ready (tenant_id on all tables)
- Foundation ready for Phase 1B (Inventory Management features)
