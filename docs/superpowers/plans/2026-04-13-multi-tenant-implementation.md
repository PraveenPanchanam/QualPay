# Multi-Tenant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Convert QualPay from a single-tenant app to a schema-per-tenant multi-tenant SaaS without losing or altering any existing data.

**Architecture:** One Postgres database. Platform-wide tables (`users`, `tenants`, `tenant_memberships`) live in `public`. Each tenant's domain tables (`employees`, `shifts`, `time_entries`, etc.) live in their own schema (e.g., `tenant_shopkiraana_llc`). Per-request middleware sets Postgres `search_path` so route handlers hit the correct tenant automatically. Existing `Role`/`RolePrivilege` permission system is preserved unchanged.

**Tech Stack:** Node.js, Express, Sequelize, Postgres, React (Vite), bcrypt, jsonwebtoken, jest, supertest.

**Spec:** `docs/superpowers/specs/2026-04-13-multi-tenant-implementation-design.md`

---

## File Structure Overview

**New backend files:**
- `backend/src/utils/schemaName.js` — slug generator
- `backend/src/utils/password.js` — bcrypt wrappers
- `backend/src/utils/jwt.js` — JWT sign/verify wrappers
- `backend/src/utils/withTx.js` — transaction threading helper
- `backend/src/middleware/authMiddleware.js`
- `backend/src/middleware/tenantScopeMiddleware.js`
- `backend/src/tenantSchema.js` — creates per-tenant schema & tables
- `backend/src/models/User.js`
- `backend/src/models/TenantMembership.js`
- `backend/src/routes/superAdmin.js`
- `backend/scripts/migrate-to-multi-tenant.js`
- `backend/tests/` — jest test files (see individual tasks)

**Modified backend files:**
- `backend/package.json` — new deps + test scripts
- `backend/src/models/Tenant.js` — rewritten for public.tenants schema (UUID PK, new cols)
- `backend/src/models/index.js` — add new models, drop cross-schema Tenant associations
- `backend/src/database.js` — ensure extensions on boot
- `backend/src/index.js` — mount auth/tenant middleware
- `backend/src/routes/auth.js` — real login + select/switch tenant
- `backend/src/routes/*.js` (all 14 existing route files) — use `withTx` helper

**New frontend files:**
- `frontend/src/api/client.js` — axios instance with JWT auto-attach
- `frontend/src/context/AuthContext.jsx` — auth state + tenant context
- `frontend/src/components/TenantPicker.jsx`
- `frontend/src/components/TenantSwitcher.jsx`
- `frontend/src/components/admin/TenantsList.jsx`
- `frontend/src/components/admin/UsersList.jsx`

**Modified frontend files:**
- `frontend/src/components/LoginScreen.jsx` — real email/password flow
- `frontend/src/App.jsx` — new routes
- `frontend/src/hooks/*.js` — tenantId in query keys

---

## Phase 0 — Setup

### Task 1: Add dependencies and test scripts

**Files:**
- Modify: `backend/package.json`

- [ ] **Step 1: Add runtime and dev dependencies**

Run:
```bash
cd backend
npm install bcrypt jsonwebtoken
npm install --save-dev jest supertest cross-env
```

- [ ] **Step 2: Add test scripts to package.json**

Edit `backend/package.json` so `scripts` contains:
```json
"scripts": {
  "start": "node src/index.js",
  "dev": "node --watch src/index.js",
  "test": "cross-env NODE_ENV=test jest --runInBand",
  "test:watch": "cross-env NODE_ENV=test jest --watch --runInBand",
  "migrate:multi-tenant": "node scripts/migrate-to-multi-tenant.js"
}
```

And add a `jest` config block at the top level:
```json
"jest": {
  "testEnvironment": "node",
  "testMatch": ["<rootDir>/tests/**/*.test.js"]
}
```

- [ ] **Step 3: Verify test runner boots**

Run: `cd backend && npx jest --listTests`
Expected: exits 0 with no tests found (no error about missing config).

- [ ] **Step 4: Commit**

```bash
git add backend/package.json backend/package-lock.json
git commit -m "chore(backend): add jest, supertest, bcrypt, jsonwebtoken"
```

---

## Phase 1 — Utilities (TDD)

### Task 2: Schema name slug utility

**Files:**
- Create: `backend/src/utils/schemaName.js`
- Test: `backend/tests/utils/schemaName.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/utils/schemaName.test.js`:
```js
const { slugifySchemaName } = require('../../src/utils/schemaName');

describe('slugifySchemaName', () => {
  test('lowercases and replaces spaces with underscores', () => {
    expect(slugifySchemaName('ShopKiraana LLC')).toBe('tenant_shopkiraana_llc');
  });

  test('strips non-alphanumeric characters', () => {
    expect(slugifySchemaName("Bob's Café & Co.")).toBe('tenant_bob_s_caf_co');
  });

  test('collapses consecutive separators', () => {
    expect(slugifySchemaName('Foo   Bar--Baz')).toBe('tenant_foo_bar_baz');
  });

  test('trims leading and trailing separators', () => {
    expect(slugifySchemaName('  Foo Bar  ')).toBe('tenant_foo_bar');
  });

  test('throws for empty or all-non-alphanum input', () => {
    expect(() => slugifySchemaName('')).toThrow();
    expect(() => slugifySchemaName('!!!')).toThrow();
  });

  test('truncates to Postgres identifier limit (63 chars including tenant_ prefix)', () => {
    const long = 'a'.repeat(100);
    const result = slugifySchemaName(long);
    expect(result.length).toBeLessThanOrEqual(63);
    expect(result.startsWith('tenant_')).toBe(true);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx jest tests/utils/schemaName.test.js`
Expected: FAIL — "Cannot find module".

- [ ] **Step 3: Implement**

Create `backend/src/utils/schemaName.js`:
```js
const PREFIX = 'tenant_';
const MAX_IDENTIFIER = 63;

function slugifySchemaName(name) {
  if (typeof name !== 'string') {
    throw new Error('slugifySchemaName: name must be a string');
  }
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!slug) {
    throw new Error(`slugifySchemaName: "${name}" contains no alphanumeric characters`);
  }
  const available = MAX_IDENTIFIER - PREFIX.length;
  return PREFIX + slug.slice(0, available);
}

module.exports = { slugifySchemaName };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx jest tests/utils/schemaName.test.js`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/utils/schemaName.js backend/tests/utils/schemaName.test.js
git commit -m "feat(backend): add schemaName slug utility"
```

---

### Task 3: Password utility

**Files:**
- Create: `backend/src/utils/password.js`
- Test: `backend/tests/utils/password.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/utils/password.test.js`:
```js
const { hashPassword, verifyPassword } = require('../../src/utils/password');

describe('password', () => {
  test('hashPassword returns a bcrypt hash that verifyPassword accepts', async () => {
    const hash = await hashPassword('correct horse battery staple');
    expect(hash).toMatch(/^\$2[aby]\$/);
    expect(await verifyPassword('correct horse battery staple', hash)).toBe(true);
  });

  test('verifyPassword returns false for wrong password', async () => {
    const hash = await hashPassword('real');
    expect(await verifyPassword('wrong', hash)).toBe(false);
  });

  test('hashPassword throws on empty password', async () => {
    await expect(hashPassword('')).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `cd backend && npx jest tests/utils/password.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `backend/src/utils/password.js`:
```js
const bcrypt = require('bcrypt');

const COST = 12;

async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new Error('hashPassword: password must be a non-empty string');
  }
  return bcrypt.hash(plain, COST);
}

async function verifyPassword(plain, hash) {
  if (!plain || !hash) return false;
  return bcrypt.compare(plain, hash);
}

module.exports = { hashPassword, verifyPassword };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx jest tests/utils/password.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/utils/password.js backend/tests/utils/password.test.js
git commit -m "feat(backend): add password hashing utility"
```

---

### Task 4: JWT utility

**Files:**
- Create: `backend/src/utils/jwt.js`
- Test: `backend/tests/utils/jwt.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/utils/jwt.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';
const { signAuthToken, verifyAuthToken, signPreAuthToken } = require('../../src/utils/jwt');

describe('jwt', () => {
  test('signAuthToken round-trips payload through verifyAuthToken', () => {
    const token = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    const claims = verifyAuthToken(token);
    expect(claims.userId).toBe('u1');
    expect(claims.tenantId).toBe('t1');
    expect(claims.isSuperAdmin).toBe(false);
    expect(claims.type).toBe('auth');
  });

  test('verifyAuthToken rejects preAuth tokens and vice-versa', () => {
    const preAuth = signPreAuthToken({ userId: 'u1' });
    expect(() => verifyAuthToken(preAuth)).toThrow(/token type/);
  });

  test('verifyAuthToken rejects malformed tokens', () => {
    expect(() => verifyAuthToken('not.a.token')).toThrow();
  });

  test('verifyAuthToken rejects tokens signed with different secret', () => {
    const jwt = require('jsonwebtoken');
    const bad = jwt.sign({ userId: 'u1', type: 'auth' }, 'other-secret');
    expect(() => verifyAuthToken(bad)).toThrow();
  });
});
```

- [ ] **Step 2: Run tests to verify failure**

Run: `cd backend && npx jest tests/utils/jwt.test.js`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `backend/src/utils/jwt.js`:
```js
const jwt = require('jsonwebtoken');

const AUTH_TTL = '12h';
const PRE_AUTH_TTL = '5m';

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET env var is required');
  return secret;
}

function signAuthToken({ userId, tenantId, isSuperAdmin }) {
  return jwt.sign(
    { userId, tenantId: tenantId || null, isSuperAdmin: !!isSuperAdmin, type: 'auth' },
    getSecret(),
    { expiresIn: AUTH_TTL }
  );
}

function signPreAuthToken({ userId }) {
  return jwt.sign({ userId, type: 'preAuth' }, getSecret(), { expiresIn: PRE_AUTH_TTL });
}

function verifyAuthToken(token) {
  const claims = jwt.verify(token, getSecret());
  if (claims.type !== 'auth') throw new Error('invalid token type');
  return claims;
}

function verifyPreAuthToken(token) {
  const claims = jwt.verify(token, getSecret());
  if (claims.type !== 'preAuth') throw new Error('invalid token type');
  return claims;
}

module.exports = { signAuthToken, signPreAuthToken, verifyAuthToken, verifyPreAuthToken };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx jest tests/utils/jwt.test.js`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/utils/jwt.js backend/tests/utils/jwt.test.js
git commit -m "feat(backend): add JWT sign/verify utility"
```

---

## Phase 2 — Public schema models

> **⚠️ Hard gate:** Once you start Task 5, do NOT restart the backend container until Task 16 (new `index.js` without `sequelize.sync({ alter: true })`) is deployed. The old `index.js` would try to ALTER the legacy integer-PK `public.tenants` to match the new UUID model and fail — or worse, damage schema. The migration script in Task 14 runs as a separate Node process with the backend container stopped, which is safe.

### Task 5: User model

**Files:**
- Create: `backend/src/models/User.js`

- [ ] **Step 1: Create User model**

Create `backend/src/models/User.js`:
```js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const User = sequelize.define('User', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  email: {
    type: 'CITEXT',
    allowNull: false,
    unique: true,
  },
  passwordHash: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'password_hash',
  },
  fullName: {
    type: DataTypes.TEXT,
    allowNull: false,
    field: 'full_name',
  },
  isSuperAdmin: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false,
    field: 'is_super_admin',
  },
}, {
  tableName: 'users',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = User;
```

- [ ] **Step 2: Verify Sequelize can load the model**

Run: `cd backend && node -e "require('./src/models/User'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/models/User.js
git commit -m "feat(backend): add User model (public schema)"
```

---

### Task 6: Rewrite Tenant model for new schema

**Files:**
- Modify: `backend/src/models/Tenant.js` (full rewrite)

- [ ] **Step 1: Rewrite Tenant model**

Replace contents of `backend/src/models/Tenant.js`:
```js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const Tenant = sequelize.define('Tenant', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  name: {
    type: DataTypes.TEXT,
    allowNull: false,
  },
  schemaName: {
    type: DataTypes.TEXT,
    allowNull: false,
    unique: true,
    field: 'schema_name',
  },
  businessType: {
    type: DataTypes.TEXT,
    allowNull: true,
    field: 'business_type',
  },
  currency: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'USD',
  },
  timezone: {
    type: DataTypes.TEXT,
    allowNull: false,
    defaultValue: 'UTC',
  },
  status: {
    type: DataTypes.ENUM('active', 'suspended'),
    allowNull: false,
    defaultValue: 'active',
  },
}, {
  tableName: 'tenants',
  schema: 'public',
  timestamps: true,
  underscored: true,
});

module.exports = Tenant;
```

- [ ] **Step 2: Verify Sequelize loads it**

Run: `cd backend && node -e "require('./src/models/Tenant'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/models/Tenant.js
git commit -m "feat(backend): rewrite Tenant model for multi-tenant public schema"
```

---

### Task 7: TenantMembership model

**Files:**
- Create: `backend/src/models/TenantMembership.js`

- [ ] **Step 1: Create TenantMembership model**

Create `backend/src/models/TenantMembership.js`:
```js
const { DataTypes } = require('sequelize');
const sequelize = require('../database');

const TenantMembership = sequelize.define('TenantMembership', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'user_id',
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'tenant_id',
  },
}, {
  tableName: 'tenant_memberships',
  schema: 'public',
  timestamps: true,
  underscored: true,
  indexes: [{ unique: true, fields: ['user_id', 'tenant_id'] }],
});

module.exports = TenantMembership;
```

- [ ] **Step 2: Verify it loads**

Run: `cd backend && node -e "require('./src/models/TenantMembership'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/models/TenantMembership.js
git commit -m "feat(backend): add TenantMembership model"
```

---

### Task 8: Update models/index.js — new models + remove cross-schema associations

**Files:**
- Modify: `backend/src/models/index.js`

**Why:** The existing file wires `Tenant.hasMany(Employee)` etc. Those associations crossed what will become a schema boundary (public ↔ tenant schema) and used integer PKs; they must be removed. The existing domain tables keep their `tenantId` integer columns (untouched by migration), but the FK constraint and Sequelize association go away. New models (User, Tenant, TenantMembership) are added with proper associations.

- [ ] **Step 1: Rewrite models/index.js**

Replace contents of `backend/src/models/index.js`:
```js
const Employee = require('./Employee');
const Shift = require('./Shift');
const ShiftTemplate = require('./ShiftTemplate');
const TimeEntry = require('./TimeEntry');
const Tenant = require('./Tenant');
const TenantMembership = require('./TenantMembership');
const User = require('./User');
const Role = require('./Role');
const RolePrivilege = require('./RolePrivilege');
const Vendor = require('./Vendor');
const ItemCatalog = require('./ItemCatalog');
const Purchase = require('./Purchase');
const PurchaseItem = require('./PurchaseItem');
const TenantSetting = require('./TenantSetting');
const ScannedFile = require('./ScannedFile');

// Public-schema associations
User.hasMany(TenantMembership, { foreignKey: 'userId', as: 'memberships', onDelete: 'CASCADE' });
TenantMembership.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Tenant.hasMany(TenantMembership, { foreignKey: 'tenantId', as: 'memberships', onDelete: 'CASCADE' });
TenantMembership.belongsTo(Tenant, { foreignKey: 'tenantId', as: 'tenant' });

// Tenant-schema associations (Tenant <-> domain associations REMOVED — those crossed a schema boundary)
Employee.hasMany(Shift, { foreignKey: 'assignedTo', as: 'shifts' });
Shift.belongsTo(Employee, { foreignKey: 'assignedTo', as: 'employee' });

Employee.hasMany(TimeEntry, { foreignKey: 'employeeId', as: 'timeEntries' });
TimeEntry.belongsTo(Employee, { foreignKey: 'employeeId', as: 'employee' });

Role.hasMany(RolePrivilege, { foreignKey: 'roleId', as: 'privileges', onDelete: 'CASCADE' });
RolePrivilege.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Role.hasMany(Employee, { foreignKey: 'roleId', as: 'employees' });
Employee.belongsTo(Role, { foreignKey: 'roleId', as: 'role' });

Vendor.hasMany(Purchase, { foreignKey: 'vendorId', as: 'purchases' });
Purchase.belongsTo(Vendor, { foreignKey: 'vendorId', as: 'vendor' });

Employee.hasMany(Purchase, { foreignKey: 'purchasedBy', as: 'purchases' });
Purchase.belongsTo(Employee, { foreignKey: 'purchasedBy', as: 'purchaser' });

Purchase.hasMany(PurchaseItem, { foreignKey: 'purchaseId', as: 'items', onDelete: 'CASCADE' });
PurchaseItem.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });

ItemCatalog.belongsTo(Vendor, { foreignKey: 'lastVendorId', as: 'lastVendor' });

ItemCatalog.hasMany(PurchaseItem, { foreignKey: 'itemId', as: 'purchaseItems' });
PurchaseItem.belongsTo(ItemCatalog, { foreignKey: 'itemId', as: 'catalogItem' });

ScannedFile.belongsTo(Purchase, { foreignKey: 'purchaseId', as: 'purchase' });
Purchase.hasMany(ScannedFile, { foreignKey: 'purchaseId', as: 'scannedFiles' });

// Tenant-scoped domain models (resolved via search_path at request time)
const TENANT_SCOPED_MODELS = [
  Employee, Shift, ShiftTemplate, TimeEntry, Role, RolePrivilege,
  Vendor, ItemCatalog, Purchase, PurchaseItem, TenantSetting, ScannedFile,
];

module.exports = {
  Employee, Shift, ShiftTemplate, TimeEntry,
  Tenant, TenantMembership, User,
  Role, RolePrivilege,
  Vendor, ItemCatalog, Purchase, PurchaseItem,
  TenantSetting, ScannedFile,
  TENANT_SCOPED_MODELS,
};
```

- [ ] **Step 2: Verify all models load**

Run: `cd backend && node -e "const m = require('./src/models'); console.log(Object.keys(m))"`
Expected: prints array including `User`, `Tenant`, `TenantMembership`, `TENANT_SCOPED_MODELS`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/models/index.js
git commit -m "feat(backend): wire public-schema associations and drop cross-schema Tenant associations"
```

---

## Phase 3 — Tenant schema management

### Task 9: tenantSchema.js — create per-tenant schema & tables

**Files:**
- Create: `backend/src/tenantSchema.js`

**Why:** When a new tenant is provisioned, we need to (a) create the Postgres schema and (b) create all domain tables inside it using existing Sequelize model definitions. This module centralizes that so provisioning and the migration script share one code path.

- [ ] **Step 1: Create tenantSchema.js**

Create `backend/src/tenantSchema.js`:
```js
const sequelize = require('./database');
const { TENANT_SCOPED_MODELS } = require('./models');

/**
 * Create a new Postgres schema and all domain tables inside it.
 * Does NOT insert any data. Caller is responsible for seeding defaults
 * (e.g., default Role rows) if desired.
 *
 * @param {string} schemaName - e.g. "tenant_shopkiraana_llc"
 * @param {Object} [opts]
 * @param {Transaction} [opts.transaction] - existing transaction to run within
 */
async function createTenantSchema(schemaName, { transaction } = {}) {
  await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`, { transaction });

  // Create each tenant-scoped table inside the schema.
  for (const Model of TENANT_SCOPED_MODELS) {
    await Model.sync({ schema: schemaName, transaction });
  }
}

async function dropTenantSchema(schemaName, { transaction } = {}) {
  await sequelize.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`, { transaction });
}

module.exports = { createTenantSchema, dropTenantSchema };
```

- [ ] **Step 2: Verify module loads**

Run: `cd backend && node -e "require('./src/tenantSchema'); console.log('ok')"`
Expected: prints `ok`.

- [ ] **Step 3: Commit**

```bash
git add backend/src/tenantSchema.js
git commit -m "feat(backend): add tenantSchema module for provisioning per-tenant schemas"
```

---

## Phase 4 — Middleware

### Task 10: withTx helper

**Files:**
- Create: `backend/src/utils/withTx.js`
- Test: `backend/tests/utils/withTx.test.js`

**Why:** `tenantScopeMiddleware` attaches a transaction to `req.tx`. Route handlers need a simple way to thread it through all Sequelize calls. `withTx(req, async (t) => {...})` is the one-line wrapper.

- [ ] **Step 1: Write failing test**

Create `backend/tests/utils/withTx.test.js`:
```js
const { withTx } = require('../../src/utils/withTx');

describe('withTx', () => {
  test('invokes callback with req.tx', async () => {
    const fakeTx = { id: 'tx-1' };
    const req = { tx: fakeTx };
    const received = await withTx(req, async (t) => t.id);
    expect(received).toBe('tx-1');
  });

  test('throws if req.tx is missing', async () => {
    const req = {};
    await expect(withTx(req, async () => 'nope')).rejects.toThrow(/req\.tx/);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `cd backend && npx jest tests/utils/withTx.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement**

Create `backend/src/utils/withTx.js`:
```js
async function withTx(req, fn) {
  if (!req.tx) {
    throw new Error('withTx: req.tx is missing — is tenantScopeMiddleware mounted?');
  }
  return fn(req.tx);
}

module.exports = { withTx };
```

- [ ] **Step 4: Run test to verify pass**

Run: `cd backend && npx jest tests/utils/withTx.test.js`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/utils/withTx.js backend/tests/utils/withTx.test.js
git commit -m "feat(backend): add withTx transaction-threading helper"
```

---

### Task 11: authMiddleware

**Files:**
- Create: `backend/src/middleware/authMiddleware.js`
- Test: `backend/tests/middleware/authMiddleware.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/middleware/authMiddleware.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';

const { authMiddleware } = require('../../src/middleware/authMiddleware');
const { signAuthToken, signPreAuthToken } = require('../../src/utils/jwt');

function mockRes() {
  return {
    statusCode: null,
    body: null,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
  };
}

describe('authMiddleware', () => {
  test('attaches req.auth for valid JWT', async () => {
    const token = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = mockRes();
    let called = false;
    await authMiddleware(req, res, () => { called = true; });
    expect(called).toBe(true);
    expect(req.auth).toEqual(expect.objectContaining({
      userId: 'u1', tenantId: 't1', isSuperAdmin: false,
    }));
  });

  test('401 when Authorization header is missing', async () => {
    const req = { headers: {} };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when token is malformed', async () => {
    const req = { headers: { authorization: 'Bearer not.a.jwt' } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when token is preAuth type', async () => {
    const pre = signPreAuthToken({ userId: 'u1' });
    const req = { headers: { authorization: `Bearer ${pre}` } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `cd backend && npx jest tests/middleware/authMiddleware.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement**

Create `backend/src/middleware/authMiddleware.js`:
```js
const { verifyAuthToken } = require('../utils/jwt');

async function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Missing or malformed Authorization header' });
  }
  try {
    const claims = verifyAuthToken(token);
    req.auth = {
      userId: claims.userId,
      tenantId: claims.tenantId,
      isSuperAdmin: claims.isSuperAdmin,
    };
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

module.exports = { authMiddleware };
```

- [ ] **Step 4: Run test to verify pass**

Run: `cd backend && npx jest tests/middleware/authMiddleware.test.js`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/middleware/authMiddleware.js backend/tests/middleware/authMiddleware.test.js
git commit -m "feat(backend): add authMiddleware that validates JWT and populates req.auth"
```

---

### Task 12: tenantScopeMiddleware

**Files:**
- Create: `backend/src/middleware/tenantScopeMiddleware.js`
- Test: `backend/tests/middleware/tenantScopeMiddleware.test.js`

**Why:** This is the security-critical piece. Given `req.auth`, it opens a Sequelize transaction and sets `search_path` on it. Super Admin without a tenant gets `search_path=public` (tenant-scoped models will error out, which is deliberate). Non-super-admin users without membership of the requested tenant get 403.

- [ ] **Step 1: Write failing tests**

Create `backend/tests/middleware/tenantScopeMiddleware.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';

jest.mock('../../src/database', () => {
  const tx = {
    commit: jest.fn().mockResolvedValue(),
    rollback: jest.fn().mockResolvedValue(),
  };
  return {
    transaction: jest.fn().mockResolvedValue(tx),
    query: jest.fn().mockResolvedValue([]),
    __tx: tx,
  };
});

jest.mock('../../src/models', () => {
  return {
    Tenant: { findByPk: jest.fn() },
    TenantMembership: { findOne: jest.fn() },
  };
});

const sequelize = require('../../src/database');
const { Tenant, TenantMembership } = require('../../src/models');
const { tenantScopeMiddleware } = require('../../src/middleware/tenantScopeMiddleware');

function mockRes() {
  return {
    statusCode: null,
    body: null,
    finishedHandlers: [],
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    on(event, fn) { if (event === 'finish') this.finishedHandlers.push(fn); },
  };
}

beforeEach(() => {
  Tenant.findByPk.mockReset();
  TenantMembership.findOne.mockReset();
  sequelize.transaction.mockClear();
  sequelize.query.mockClear();
  sequelize.__tx.commit.mockClear();
  sequelize.__tx.rollback.mockClear();
});

describe('tenantScopeMiddleware', () => {
  test('sets search_path and attaches req.tx for member of active tenant', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'active' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    const res = mockRes();
    let called = false;
    await tenantScopeMiddleware(req, res, () => { called = true; });
    expect(called).toBe(true);
    expect(req.tx).toBe(sequelize.__tx);
    expect(sequelize.query).toHaveBeenCalledWith(
      expect.stringMatching(/SET LOCAL search_path TO "tenant_a", public/),
      expect.any(Object)
    );
  });

  test('403 when user is not a member of the tenant', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'active' });
    TenantMembership.findOne.mockResolvedValue(null);
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(403);
  });

  test('403 when tenant is suspended', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'suspended' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(403);
  });

  test('super admin with tenantId=null gets search_path=public, no membership check', async () => {
    const req = { auth: { userId: 'u1', tenantId: null, isSuperAdmin: true } };
    const res = mockRes();
    let called = false;
    await tenantScopeMiddleware(req, res, () => { called = true; });
    expect(called).toBe(true);
    expect(req.tx).toBe(sequelize.__tx);
    expect(TenantMembership.findOne).not.toHaveBeenCalled();
    expect(sequelize.query).toHaveBeenCalledWith(
      expect.stringMatching(/SET LOCAL search_path TO public/),
      expect.any(Object)
    );
  });

  test('super admin with tenantId set skips membership check and uses that tenant schema', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: true } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'active' });
    const res = mockRes();
    let called = false;
    await tenantScopeMiddleware(req, res, () => { called = true; });
    expect(called).toBe(true);
    expect(TenantMembership.findOne).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `cd backend && npx jest tests/middleware/tenantScopeMiddleware.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement**

Create `backend/src/middleware/tenantScopeMiddleware.js`:
```js
const sequelize = require('../database');
const { Tenant, TenantMembership } = require('../models');

async function tenantScopeMiddleware(req, res, next) {
  const { userId, tenantId, isSuperAdmin } = req.auth || {};
  if (!userId) return res.status(401).json({ error: 'Not authenticated' });

  let schemaName = null;

  if (tenantId) {
    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    if (tenant.status !== 'active') return res.status(403).json({ error: 'Tenant is not active' });

    if (!isSuperAdmin) {
      const membership = await TenantMembership.findOne({ where: { userId, tenantId } });
      if (!membership) return res.status(403).json({ error: 'Not a member of this tenant' });
    }

    schemaName = tenant.schemaName;
  } else if (!isSuperAdmin) {
    return res.status(400).json({ error: 'No active tenant' });
  }

  const tx = await sequelize.transaction();
  try {
    const setPath = schemaName
      ? `SET LOCAL search_path TO "${schemaName}", public`
      : `SET LOCAL search_path TO public`;
    await sequelize.query(setPath, { transaction: tx });

    req.tx = tx;

    let committed = false;
    res.on('finish', async () => {
      if (committed) return;
      committed = true;
      if (res.statusCode >= 400) await tx.rollback();
      else await tx.commit();
    });

    return next();
  } catch (err) {
    await tx.rollback();
    return res.status(500).json({ error: 'Failed to scope request to tenant' });
  }
}

module.exports = { tenantScopeMiddleware };
```

- [ ] **Step 4: Run test to verify pass**

Run: `cd backend && npx jest tests/middleware/tenantScopeMiddleware.test.js`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/middleware/tenantScopeMiddleware.js backend/tests/middleware/tenantScopeMiddleware.test.js
git commit -m "feat(backend): add tenantScopeMiddleware that sets search_path per request"
```

---

## Phase 5 — Migration script

### Task 13: migrate-to-multi-tenant.js

**Files:**
- Create: `backend/scripts/migrate-to-multi-tenant.js`

**Why:** Moves all existing domain tables from `public` into `tenant_shopkiraana_llc` via `ALTER TABLE ... SET SCHEMA` (metadata-only, zero row copy), creates the new public tables, seeds a Super Admin and the ShopKiraana Owner. Atomic; rolls back on any row-count mismatch. See spec Section 6 for the full contract.

**IMPORTANT:** This task writes the script but does NOT run it. Running happens in Task 14.

- [ ] **Step 1: Create the migration script**

Create `backend/scripts/migrate-to-multi-tenant.js`:
```js
#!/usr/bin/env node
/**
 * One-time migration: single-tenant → multi-tenant.
 * Moves all domain tables from `public` into `tenant_shopkiraana_llc`.
 * Creates public.users/tenants/tenant_memberships; seeds Super Admin + Owner.
 * Required env: JWT_SECRET, SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD,
 *               SHOPKIRAANA_OWNER_EMAIL, SHOPKIRAANA_OWNER_PASSWORD.
 */
require('dotenv').config();
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const sequelize = require('../src/database');
const { hashPassword } = require('../src/utils/password');

const SHOPKIRAANA_NAME = 'ShopKiraana LLC';
const SHOPKIRAANA_SCHEMA = 'tenant_shopkiraana_llc';

const DOMAIN_TABLES = [
  'employees', 'shifts', 'shift_templates', 'time_entries',
  'roles', 'role_privileges',
  'vendors', 'item_catalogs', 'purchases', 'purchase_items',
  'tenant_settings', 'scanned_files',
];

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

async function tableExists(schema, table) {
  const [rows] = await sequelize.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = :schema AND table_name = :table`,
    { replacements: { schema, table } }
  );
  return rows.length > 0;
}

async function countRows(schema, table) {
  const [rows] = await sequelize.query(`SELECT count(*)::int AS c FROM "${schema}"."${table}"`);
  return rows[0].c;
}

async function preflight() {
  console.log('→ Pre-flight checks');

  if (await tableExists('public', 'tenant_memberships')) {
    throw new Error('public.tenant_memberships already exists — migration has already run. Aborting.');
  }

  requireEnv('JWT_SECRET');
  requireEnv('SUPER_ADMIN_EMAIL');
  requireEnv('SUPER_ADMIN_PASSWORD');
  requireEnv('SHOPKIRAANA_OWNER_EMAIL');
  requireEnv('SHOPKIRAANA_OWNER_PASSWORD');

  await sequelize.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
  await sequelize.query(`CREATE EXTENSION IF NOT EXISTS citext`);

  // pg_dump backup using execFile (no shell — avoids injection)
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.resolve(__dirname, '..', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `pre-multi-tenant-${stamp}.sql`);
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  console.log(`  Writing backup to ${backupFile}`);
  execFileSync(
    'pg_dump',
    [
      '-h', DB_HOST || 'db',
      '-p', String(DB_PORT || 5432),
      '-U', DB_USER || 'qualpay',
      '-d', DB_NAME || 'qualpay',
      '-f', backupFile,
    ],
    { env: { ...process.env, PGPASSWORD: DB_PASSWORD || '' }, stdio: 'inherit' }
  );

  const counts = {};
  for (const tbl of DOMAIN_TABLES) {
    if (await tableExists('public', tbl)) {
      counts[tbl] = await countRows('public', tbl);
    }
  }
  console.log('  Pre-migration row counts:', counts);

  let legacyTenant = null;
  if (await tableExists('public', 'tenants')) {
    const [rows] = await sequelize.query(`SELECT * FROM public.tenants LIMIT 1`);
    legacyTenant = rows[0] || null;
  }
  console.log('  Legacy tenant row:', legacyTenant);

  return { counts, legacyTenant };
}

async function runTransaction({ counts, legacyTenant }) {
  console.log('→ Running migration transaction');
  await sequelize.transaction(async (tx) => {
    await sequelize.query(`CREATE SCHEMA "${SHOPKIRAANA_SCHEMA}"`, { transaction: tx });

    // Drop FKs that reference public.tenants before moving their tables
    const [fks] = await sequelize.query(
      `SELECT conname, conrelid::regclass::text AS table
         FROM pg_constraint
         WHERE contype = 'f'
           AND confrelid = 'public.tenants'::regclass`,
      { transaction: tx }
    );
    for (const fk of fks) {
      await sequelize.query(
        `ALTER TABLE ${fk.table} DROP CONSTRAINT "${fk.conname}"`,
        { transaction: tx }
      );
    }

    for (const tbl of DOMAIN_TABLES) {
      if (await tableExists('public', tbl)) {
        await sequelize.query(
          `ALTER TABLE public."${tbl}" SET SCHEMA "${SHOPKIRAANA_SCHEMA}"`,
          { transaction: tx }
        );
      }
    }

    if (await tableExists('public', 'tenants')) {
      await sequelize.query(`DROP TABLE public.tenants CASCADE`, { transaction: tx });
    }

    const { User, Tenant, TenantMembership } = require('../src/models');
    await User.sync({ transaction: tx });
    await Tenant.sync({ transaction: tx });
    await TenantMembership.sync({ transaction: tx });

    const tenantRow = await Tenant.create({
      name: SHOPKIRAANA_NAME,
      schemaName: SHOPKIRAANA_SCHEMA,
      businessType: legacyTenant ? legacyTenant.business_type || legacyTenant.businessType : null,
      currency: 'USD',
      timezone: 'UTC',
      status: 'active',
    }, { transaction: tx });

    const superAdmin = await User.create({
      email: process.env.SUPER_ADMIN_EMAIL,
      passwordHash: await hashPassword(process.env.SUPER_ADMIN_PASSWORD),
      fullName: 'Super Admin',
      isSuperAdmin: true,
    }, { transaction: tx });

    const owner = await User.create({
      email: process.env.SHOPKIRAANA_OWNER_EMAIL,
      passwordHash: await hashPassword(process.env.SHOPKIRAANA_OWNER_PASSWORD),
      fullName: 'ShopKiraana Owner',
      isSuperAdmin: false,
    }, { transaction: tx });

    await TenantMembership.create({
      userId: owner.id,
      tenantId: tenantRow.id,
    }, { transaction: tx });

    for (const [tbl, expected] of Object.entries(counts)) {
      const actual = await countRows(SHOPKIRAANA_SCHEMA, tbl);
      if (actual !== expected) {
        throw new Error(`Row count mismatch for ${tbl}: expected ${expected}, got ${actual}`);
      }
    }
    console.log('  Row count assertion passed for all tables.');
    console.log('  Super Admin ID:', superAdmin.id);
    console.log('  ShopKiraana Owner ID:', owner.id);
    console.log('  ShopKiraana Tenant ID:', tenantRow.id);
  });

  console.log('→ Migration transaction committed');
}

async function postflight() {
  console.log('→ Post-commit sanity checks');
  await sequelize.query(`SET search_path TO "${SHOPKIRAANA_SCHEMA}", public`);
  const { Employee, Shift } = require('../src/models');
  const empCount = await Employee.count();
  const shiftCount = await Shift.count();
  console.log(`  Employees resolved via search_path: ${empCount}`);
  console.log(`  Shifts resolved via search_path: ${shiftCount}`);
}

(async () => {
  try {
    const state = await preflight();
    await runTransaction(state);
    await postflight();
    console.log('\n✅ Migration complete.');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ Migration FAILED:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
})();
```

- [ ] **Step 2: Verify script parses**

Run: `cd backend && node --check scripts/migrate-to-multi-tenant.js`
Expected: exits 0 with no output.

- [ ] **Step 3: Commit**

```bash
git add backend/scripts/migrate-to-multi-tenant.js
git commit -m "feat(backend): add migrate-to-multi-tenant script"
```

---

### Task 14: Run migration against dev DB and verify

**Files:** none (operational task)

**Precondition:** `docker-compose up -d db` running (or equivalent dev DB accessible).

- [ ] **Step 1: Set required env vars**

Add to `backend/.env` (or export in shell) — use dev-safe values:
```
JWT_SECRET=dev-secret-change-me
SUPER_ADMIN_EMAIL=superadmin@qualsharp.local
SUPER_ADMIN_PASSWORD=ChangeMeSuper123!
SHOPKIRAANA_OWNER_EMAIL=owner@shopkiraana.local
SHOPKIRAANA_OWNER_PASSWORD=ChangeMeOwner123!
```

- [ ] **Step 2: Stop the backend container so DDL has exclusive access**

Run: `docker-compose stop backend`

- [ ] **Step 3: Run the migration from inside a backend container**

Run (from project root):
```bash
docker-compose run --rm backend npm run migrate:multi-tenant
```

Expected output ends with:
```
✅ Migration complete.
```

- [ ] **Step 4: Verify with psql**

Run:
```bash
docker-compose exec db psql -U qualpay -d qualpay \
  -c "\dn" \
  -c "\dt tenant_shopkiraana_llc.*" \
  -c "SELECT name, schema_name, status FROM public.tenants;" \
  -c "SELECT email, is_super_admin FROM public.users;"
```

Expected:
- Schema list includes `public` and `tenant_shopkiraana_llc`
- `tenant_shopkiraana_llc.*` lists all domain tables
- `public.tenants` has one row: `ShopKiraana LLC | tenant_shopkiraana_llc | active`
- `public.users` has two rows (super admin and owner)

- [ ] **Step 5: Keep backend stopped**

Do NOT restart the backend yet. The current `backend/src/index.js` still has `sequelize.sync({ alter: true })` which would fight with the newly migrated schema. Restart happens at the end of Task 16 after the index.js rewrite.

---

## Phase 6 — Auth routes

### Task 15: Rewrite auth route — real login + select-tenant

**Files:**
- Modify: `backend/src/routes/auth.js` (full rewrite)
- Test: `backend/tests/routes/auth.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/routes/auth.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';

const request = require('supertest');
const express = require('express');

jest.mock('../../src/models', () => {
  return {
    User: { findOne: jest.fn(), findByPk: jest.fn() },
    TenantMembership: { findAll: jest.fn(), findOne: jest.fn() },
    Tenant: { findByPk: jest.fn(), findAll: jest.fn() },
  };
});
jest.mock('../../src/utils/password', () => ({
  verifyPassword: jest.fn(),
  hashPassword: jest.fn(),
}));

const { User, TenantMembership, Tenant } = require('../../src/models');
const { verifyPassword } = require('../../src/utils/password');
const authRouter = require('../../src/routes/auth');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

beforeEach(() => {
  User.findOne.mockReset();
  User.findByPk.mockReset();
  TenantMembership.findAll.mockReset();
  TenantMembership.findOne.mockReset();
  Tenant.findByPk.mockReset();
  Tenant.findAll.mockReset();
  verifyPassword.mockReset();
});

describe('POST /api/auth/login', () => {
  test('returns 401 for unknown email', async () => {
    User.findOne.mockResolvedValue(null);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'x' });
    expect(res.status).toBe(401);
  });

  test('returns 401 for wrong password', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(false);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'x' });
    expect(res.status).toBe(401);
  });

  test('returns token + tenant for single-tenant user', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }]);
    Tenant.findByPk.mockResolvedValue({ id: 't1', name: 'Acme', status: 'active' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.tenant).toEqual(expect.objectContaining({ id: 't1', name: 'Acme' }));
  });

  test('returns preAuthToken + memberships for multi-tenant user', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }, { tenantId: 't2' }]);
    Tenant.findByPk
      .mockResolvedValueOnce({ id: 't1', name: 'Acme', status: 'active' })
      .mockResolvedValueOnce({ id: 't2', name: 'Beta', status: 'active' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.preAuthToken).toBeTruthy();
    expect(res.body.tenants).toHaveLength(2);
  });

  test('returns token + tenants for super admin', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'sa@e.com', fullName: 'SA', passwordHash: 'h', isSuperAdmin: true });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([]);
    Tenant.findAll.mockResolvedValue([
      { id: 't1', name: 'Acme', status: 'active' },
      { id: 't2', name: 'Beta', status: 'active' },
    ]);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'sa@e.com', password: 'x' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.tenants).toHaveLength(2);
    expect(res.body.user.isSuperAdmin).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `cd backend && npx jest tests/routes/auth.test.js`
Expected: FAIL.

- [ ] **Step 3: Rewrite auth route**

Replace contents of `backend/src/routes/auth.js`:
```js
const express = require('express');
const router = express.Router();
const { User, TenantMembership, Tenant } = require('../models');
const { verifyPassword } = require('../utils/password');
const { signAuthToken, signPreAuthToken, verifyPreAuthToken, verifyAuthToken } = require('../utils/jwt');

function publicUser(u) {
  return { id: u.id, email: u.email, fullName: u.fullName, isSuperAdmin: u.isSuperAdmin };
}

function publicTenant(t) {
  return { id: t.id, name: t.name, status: t.status };
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    const user = await User.findOne({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.isSuperAdmin) {
      const tenants = await Tenant.findAll({ where: { status: 'active' } });
      const token = signAuthToken({ userId: user.id, tenantId: null, isSuperAdmin: true });
      return res.json({
        token,
        user: publicUser(user),
        tenants: tenants.map(publicTenant),
      });
    }

    const memberships = await TenantMembership.findAll({ where: { userId: user.id } });
    if (memberships.length === 0) {
      return res.status(403).json({ error: 'No tenant membership' });
    }

    if (memberships.length === 1) {
      const tenant = await Tenant.findByPk(memberships[0].tenantId);
      if (!tenant || tenant.status !== 'active') {
        return res.status(403).json({ error: 'Tenant not active' });
      }
      const token = signAuthToken({ userId: user.id, tenantId: tenant.id, isSuperAdmin: false });
      return res.json({ token, user: publicUser(user), tenant: publicTenant(tenant) });
    }

    const tenants = [];
    for (const m of memberships) {
      const t = await Tenant.findByPk(m.tenantId);
      if (t && t.status === 'active') tenants.push(publicTenant(t));
    }
    const preAuthToken = signPreAuthToken({ userId: user.id });
    return res.json({ preAuthToken, user: publicUser(user), tenants });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

router.post('/select-tenant', async (req, res) => {
  try {
    const header = req.headers.authorization || '';
    const [, token] = header.split(' ');
    if (!token) return res.status(401).json({ error: 'Missing token' });

    let userId, isSuperAdmin = false;
    try {
      const claims = verifyAuthToken(token);
      userId = claims.userId;
      isSuperAdmin = claims.isSuperAdmin;
    } catch (_) {
      const claims = verifyPreAuthToken(token);
      userId = claims.userId;
    }

    const { tenantId } = req.body || {};
    if (!tenantId) return res.status(400).json({ error: 'tenantId required' });

    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    if (tenant.status !== 'active') return res.status(403).json({ error: 'Tenant not active' });

    if (!isSuperAdmin) {
      const membership = await TenantMembership.findOne({ where: { userId, tenantId } });
      if (!membership) return res.status(403).json({ error: 'Not a member of this tenant' });
    }

    const user = await User.findByPk(userId);
    const newToken = signAuthToken({ userId, tenantId, isSuperAdmin: user.isSuperAdmin });
    return res.json({ token: newToken, user: publicUser(user), tenant: publicTenant(tenant) });
  } catch (err) {
    console.error('select-tenant error:', err);
    return res.status(401).json({ error: 'Invalid token' });
  }
});

module.exports = router;
```

- [ ] **Step 4: Run tests to verify pass**

Run: `cd backend && npx jest tests/routes/auth.test.js`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/auth.js backend/tests/routes/auth.test.js
git commit -m "feat(backend): real email/password login + select-tenant endpoint"
```

---

## Phase 7 — Wire middleware & adapt routes

### Task 16: Mount middleware in index.js

**Files:**
- Modify: `backend/src/index.js`

- [ ] **Step 1: Rewrite index.js to wire middleware**

Replace contents of `backend/src/index.js`:
```js
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const sequelize = require('./database');

if (!fs.existsSync('/app/receipts')) fs.mkdirSync('/app/receipts', { recursive: true });

const authRouter = require('./routes/auth');
const employeesRouter = require('./routes/employees');
const shiftsRouter = require('./routes/shifts');
const payrollRouter = require('./routes/payroll');
const timeEntriesRouter = require('./routes/timeEntries');
const rolesRouter = require('./routes/roles');
const vendorsRouter = require('./routes/vendors');
const itemsRouter = require('./routes/items');
const purchasesRouter = require('./routes/purchases');
const analyticsRouter = require('./routes/analytics');
const receiptsRouter = require('./routes/receipts');
const settingsRouter = require('./routes/settings');
const gdriveRouter = require('./routes/gdrive');
const invoiceHistoryRouter = require('./routes/invoiceHistory');
const superAdminRouter = require('./routes/superAdmin');

const { authMiddleware } = require('./middleware/authMiddleware');
const { tenantScopeMiddleware } = require('./middleware/tenantScopeMiddleware');
const { startSweepScheduler } = require('./jobs/sweepScheduler');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.url}`);
  next();
});

// Public
app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));
app.use('/api/auth', authRouter);

// Super Admin back-office (auth required; super-admin gate inside router)
app.use('/api/admin', authMiddleware, superAdminRouter);

// All other /api/* routes: auth + tenant scope
app.use('/api', authMiddleware, tenantScopeMiddleware);

app.use('/api/employees', employeesRouter);
app.use('/api/shifts', shiftsRouter);
app.use('/api/payroll', payrollRouter);
app.use('/api/time-entries', timeEntriesRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/vendors', vendorsRouter);
app.use('/api/items', itemsRouter);
app.use('/api/purchases', purchasesRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/receipts', receiptsRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/gdrive', gdriveRouter);
app.use('/api/invoice-history', invoiceHistoryRouter);

app.use('/receipts', express.static('/app/receipts'));

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, _req, res, _next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established.');
    await sequelize.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
    await sequelize.query(`CREATE EXTENSION IF NOT EXISTS citext`);
    const { User, Tenant, TenantMembership } = require('./models');
    await User.sync();
    await Tenant.sync();
    await TenantMembership.sync();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`QualPay backend running on port ${PORT}`);
      startSweepScheduler().catch((err) => console.error('Failed to start sweep scheduler:', err.message));
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

start();
```

**Note:** Top-level `sequelize.sync({ alter: true })` is removed. Domain tables now live in per-tenant schemas, managed by `tenantSchema.js`. Public-schema models are synced explicitly.

- [ ] **Step 2: Smoke-check boot**

Run: `docker-compose restart backend && docker-compose logs backend --tail=50`
Expected: "Database connection established." and "QualPay backend running on port 3001".

- [ ] **Step 3: Commit**

```bash
git add backend/src/index.js
git commit -m "feat(backend): wire auth + tenant-scope middleware, remove global sync"
```

---

### Task 17: Adapt all domain routes to use `req.tx`

**Files:**
- Modify: `backend/src/routes/employees.js`
- Modify: `backend/src/routes/shifts.js`
- Modify: `backend/src/routes/payroll.js`
- Modify: `backend/src/routes/timeEntries.js`
- Modify: `backend/src/routes/roles.js`
- Modify: `backend/src/routes/vendors.js`
- Modify: `backend/src/routes/items.js`
- Modify: `backend/src/routes/purchases.js`
- Modify: `backend/src/routes/analytics.js`
- Modify: `backend/src/routes/receipts.js`
- Modify: `backend/src/routes/settings.js`
- Modify: `backend/src/routes/gdrive.js`
- Modify: `backend/src/routes/invoiceHistory.js`

**Why:** Every Sequelize call in every route handler must run inside the transaction set up by `tenantScopeMiddleware`. Otherwise it uses a different pool connection with stale `search_path` and either errors out or (worse) hits the wrong schema.

**Pattern to apply in every handler:**
- Import `withTx`: `const { withTx } = require('../utils/withTx');`
- Wrap every handler body in `await withTx(req, async (tx) => { ... })`
- Add `{ transaction: tx }` to every Sequelize call

**Example conversion** (from `routes/employees.js`):

Before:
```js
router.get('/', async (req, res) => {
  try {
    const employees = await Employee.findAll({ include: [{ model: Role, as: 'role' }] });
    res.json(employees);
  } catch (err) { res.status(500).json({ error: err.message }); }
});
```

After:
```js
const { withTx } = require('../utils/withTx');

router.get('/', async (req, res) => {
  try {
    const employees = await withTx(req, (tx) =>
      Employee.findAll({ include: [{ model: Role, as: 'role' }], transaction: tx })
    );
    res.json(employees);
  } catch (err) { res.status(500).json({ error: err.message }); }
});
```

- [ ] **Step 1: Convert routes/employees.js** — apply the pattern above.

- [ ] **Step 2: Convert routes/shifts.js** — same pattern.

- [ ] **Step 3: Convert routes/payroll.js** — same pattern.

- [ ] **Step 4: Convert routes/timeEntries.js** — same pattern.

- [ ] **Step 5: Convert routes/roles.js** — same pattern.

- [ ] **Step 6: Convert routes/vendors.js** — same pattern.

- [ ] **Step 7: Convert routes/items.js** — same pattern.

- [ ] **Step 8: Convert routes/purchases.js** — same pattern.

- [ ] **Step 9: Convert routes/analytics.js** — same pattern.

- [ ] **Step 10: Convert routes/receipts.js** — same pattern.

- [ ] **Step 11: Convert routes/settings.js** — same pattern.

- [ ] **Step 12: Convert routes/gdrive.js** — same pattern.

- [ ] **Step 13: Convert routes/invoiceHistory.js** — same pattern.

- [ ] **Step 14: Grep for missed Sequelize calls without `transaction`**

Run:
```bash
cd backend && grep -nE '\b(Employee|Shift|ShiftTemplate|TimeEntry|Role|RolePrivilege|Vendor|ItemCatalog|Purchase|PurchaseItem|TenantSetting|ScannedFile)\.(findAll|findOne|findByPk|create|update|destroy|count|bulkCreate|findAndCountAll|upsert)\b' src/routes/ | grep -v 'transaction'
```
Expected: no output.

- [ ] **Step 15: Smoke test an endpoint**

Restart backend. Log in as ShopKiraana Owner and fetch employees:
```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@shopkiraana.local","password":"ChangeMeOwner123!"}' | jq -r .token)

curl -s -H "Authorization: Bearer $TOKEN" http://localhost:3001/api/employees | jq 'length'
```
Expected: prints same count as `SELECT count(*) FROM tenant_shopkiraana_llc.employees`.

- [ ] **Step 16: Commit**

```bash
git add backend/src/routes/
git commit -m "feat(backend): thread tenant transaction into every domain route"
```

---

## Phase 8 — Super Admin API

### Task 18: Super Admin routes — tenants + users

**Files:**
- Create: `backend/src/routes/superAdmin.js`
- Test: `backend/tests/routes/superAdmin.test.js`

- [ ] **Step 1: Write failing tests**

Create `backend/tests/routes/superAdmin.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';

jest.mock('../../src/models', () => ({
  User: { findAll: jest.fn(), findByPk: jest.fn(), create: jest.fn() },
  Tenant: { findAll: jest.fn(), findByPk: jest.fn(), create: jest.fn() },
  TenantMembership: { create: jest.fn(), destroy: jest.fn(), findOrCreate: jest.fn() },
}));
jest.mock('../../src/utils/password', () => ({ hashPassword: jest.fn().mockResolvedValue('HASHED') }));
jest.mock('../../src/tenantSchema', () => ({ createTenantSchema: jest.fn().mockResolvedValue() }));
jest.mock('../../src/database', () => ({
  transaction: (fn) => fn({}),
}));

const request = require('supertest');
const express = require('express');
const { Tenant } = require('../../src/models');
const { createTenantSchema } = require('../../src/tenantSchema');
const superAdminRouter = require('../../src/routes/superAdmin');

function buildApp(isSuperAdmin) {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.auth = { userId: 'u1', tenantId: null, isSuperAdmin }; next(); });
  app.use('/api/admin', superAdminRouter);
  return app;
}

beforeEach(() => { jest.clearAllMocks(); });

describe('super admin gate', () => {
  test('403 for non-super-admin', async () => {
    const res = await request(buildApp(false)).get('/api/admin/tenants');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/admin/tenants', () => {
  test('returns tenant list for super admin', async () => {
    Tenant.findAll.mockResolvedValue([{ id: 't1', name: 'Acme', status: 'active' }]);
    const res = await request(buildApp(true)).get('/api/admin/tenants');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('POST /api/admin/tenants', () => {
  test('creates a tenant schema and registry row', async () => {
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockResolvedValue({ id: 't2', name: "Bob's Cafe", schemaName: 'tenant_bob_s_cafe' });
    const res = await request(buildApp(true)).post('/api/admin/tenants')
      .send({ name: "Bob's Cafe", businessType: 'cafe', currency: 'USD', timezone: 'UTC' });
    expect(res.status).toBe(201);
    expect(createTenantSchema).toHaveBeenCalledWith('tenant_bob_s_cafe', expect.any(Object));
    expect(Tenant.create).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run test to verify failure**

Run: `cd backend && npx jest tests/routes/superAdmin.test.js`
Expected: FAIL.

- [ ] **Step 3: Implement the router**

Create `backend/src/routes/superAdmin.js`:
```js
const express = require('express');
const router = express.Router();
const sequelize = require('../database');
const { User, Tenant, TenantMembership } = require('../models');
const { hashPassword } = require('../utils/password');
const { slugifySchemaName } = require('../utils/schemaName');
const { createTenantSchema } = require('../tenantSchema');

// Gate: super admin only
router.use((req, res, next) => {
  if (!req.auth?.isSuperAdmin) return res.status(403).json({ error: 'Super admin required' });
  next();
});

// Tenants
router.get('/tenants', async (_req, res) => {
  try {
    const tenants = await Tenant.findAll({ order: [['createdAt', 'DESC']] });
    res.json(tenants);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/tenants', async (req, res) => {
  const { name, businessType, currency, timezone, ownerEmail, ownerPassword, ownerFullName } = req.body || {};
  if (!name) return res.status(400).json({ error: 'name is required' });

  try {
    let schemaName = slugifySchemaName(name);
    const existing = await Tenant.findAll({ where: { schemaName } });
    if (existing.length > 0) schemaName = `${schemaName}_${Date.now()}`;

    const result = await sequelize.transaction(async (tx) => {
      await createTenantSchema(schemaName, { transaction: tx });
      const tenant = await Tenant.create({
        name,
        schemaName,
        businessType: businessType || null,
        currency: currency || 'USD',
        timezone: timezone || 'UTC',
        status: 'active',
      }, { transaction: tx });

      let owner = null;
      if (ownerEmail && ownerPassword) {
        owner = await User.create({
          email: ownerEmail,
          passwordHash: await hashPassword(ownerPassword),
          fullName: ownerFullName || ownerEmail,
          isSuperAdmin: false,
        }, { transaction: tx });
        await TenantMembership.create({ userId: owner.id, tenantId: tenant.id }, { transaction: tx });
      }
      return { tenant, owner };
    });

    res.status(201).json(result);
  } catch (err) {
    console.error('create tenant error:', err);
    res.status(500).json({ error: err.message });
  }
});

// Users
router.get('/users', async (_req, res) => {
  try {
    const users = await User.findAll({
      attributes: ['id', 'email', 'fullName', 'isSuperAdmin', 'createdAt'],
      order: [['createdAt', 'DESC']],
    });
    res.json(users);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/users', async (req, res) => {
  const { email, password, fullName, isSuperAdmin, tenantIds } = req.body || {};
  if (!email || !password || !fullName) return res.status(400).json({ error: 'email, password, fullName required' });
  try {
    const result = await sequelize.transaction(async (tx) => {
      const user = await User.create({
        email, fullName,
        passwordHash: await hashPassword(password),
        isSuperAdmin: !!isSuperAdmin,
      }, { transaction: tx });
      for (const tenantId of (tenantIds || [])) {
        await TenantMembership.create({ userId: user.id, tenantId }, { transaction: tx });
      }
      return user;
    });
    res.status(201).json({ id: result.id, email: result.email, fullName: result.fullName });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/users/:id/password', async (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'password required' });
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.passwordHash = await hashPassword(password);
    await user.save();
    res.json({ ok: true });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post('/users/:id/memberships', async (req, res) => {
  const { tenantId } = req.body || {};
  if (!tenantId) return res.status(400).json({ error: 'tenantId required' });
  try {
    const [m] = await TenantMembership.findOrCreate({
      where: { userId: req.params.id, tenantId },
      defaults: { userId: req.params.id, tenantId },
    });
    res.status(201).json(m);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

router.delete('/users/:id/memberships/:tenantId', async (req, res) => {
  try {
    await TenantMembership.destroy({ where: { userId: req.params.id, tenantId: req.params.tenantId } });
    res.status(204).end();
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;
```

- [ ] **Step 4: Run test to verify pass**

Run: `cd backend && npx jest tests/routes/superAdmin.test.js`
Expected: PASS (3 tests).

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/superAdmin.js backend/tests/routes/superAdmin.test.js
git commit -m "feat(backend): super admin API for tenants and users"
```

---

## Phase 9 — Cross-tenant leak regression test

### Task 19: Integration test — two tenants can't see each other's data

**Files:**
- Create: `backend/tests/integration/crossTenantLeak.test.js`

**Precondition:** Test DB available. The test creates two tenant schemas, seeds one employee in each, and exercises `/api/employees` from each tenant's viewpoint.

**Why:** The single most valuable test in the suite. If it passes, multi-tenancy fundamentally works.

- [ ] **Step 1: Write the integration test**

Create `backend/tests/integration/crossTenantLeak.test.js`:
```js
process.env.JWT_SECRET = 'test-secret-please-ignore';

const request = require('supertest');
const express = require('express');
const cors = require('cors');

const skip = process.env.INTEGRATION !== '1';
const maybeDescribe = skip ? describe.skip : describe;

maybeDescribe('cross-tenant leak regression', () => {
  let app;
  let tenantA, tenantB;
  let tokenA, tokenB;

  beforeAll(async () => {
    const sequelize = require('../../src/database');
    const { User, Tenant, TenantMembership, Employee } = require('../../src/models');
    const { createTenantSchema } = require('../../src/tenantSchema');
    const { hashPassword } = require('../../src/utils/password');
    const { signAuthToken } = require('../../src/utils/jwt');

    await sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS citext');
    await User.sync();
    await Tenant.sync();
    await TenantMembership.sync();

    await sequelize.transaction(async (tx) => {
      await createTenantSchema('tenant_test_a', { transaction: tx });
      await createTenantSchema('tenant_test_b', { transaction: tx });
      tenantA = await Tenant.create({ name: 'Test A', schemaName: 'tenant_test_a', currency: 'USD', timezone: 'UTC', status: 'active' }, { transaction: tx });
      tenantB = await Tenant.create({ name: 'Test B', schemaName: 'tenant_test_b', currency: 'USD', timezone: 'UTC', status: 'active' }, { transaction: tx });

      const uA = await User.create({ email: `test-a-${Date.now()}@x.com`, passwordHash: await hashPassword('x'), fullName: 'A', isSuperAdmin: false }, { transaction: tx });
      const uB = await User.create({ email: `test-b-${Date.now()}@x.com`, passwordHash: await hashPassword('x'), fullName: 'B', isSuperAdmin: false }, { transaction: tx });
      await TenantMembership.create({ userId: uA.id, tenantId: tenantA.id }, { transaction: tx });
      await TenantMembership.create({ userId: uB.id, tenantId: tenantB.id }, { transaction: tx });
      tokenA = signAuthToken({ userId: uA.id, tenantId: tenantA.id, isSuperAdmin: false });
      tokenB = signAuthToken({ userId: uB.id, tenantId: tenantB.id, isSuperAdmin: false });
    });

    await sequelize.query(`SET search_path TO tenant_test_a, public`);
    await Employee.create({ name: 'ALICE-A', department: 'a', designation: 'a', type: 'hourly', rate: 1, frequency: 'hourly' });
    await sequelize.query(`SET search_path TO tenant_test_b, public`);
    await Employee.create({ name: 'BOB-B', department: 'b', designation: 'b', type: 'hourly', rate: 1, frequency: 'hourly' });
    await sequelize.query(`SET search_path TO public`);

    const { authMiddleware } = require('../../src/middleware/authMiddleware');
    const { tenantScopeMiddleware } = require('../../src/middleware/tenantScopeMiddleware');
    app = express();
    app.use(cors());
    app.use(express.json());
    app.use('/api/auth', require('../../src/routes/auth'));
    app.use('/api', authMiddleware, tenantScopeMiddleware);
    app.use('/api/employees', require('../../src/routes/employees'));
  });

  afterAll(async () => {
    const sequelize = require('../../src/database');
    await sequelize.query('DROP SCHEMA IF EXISTS tenant_test_a CASCADE');
    await sequelize.query('DROP SCHEMA IF EXISTS tenant_test_b CASCADE');
    await sequelize.close();
  });

  test('tenant A user sees only tenant A employees', async () => {
    const res = await request(app).get('/api/employees').set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    const names = res.body.map((e) => e.name);
    expect(names).toContain('ALICE-A');
    expect(names).not.toContain('BOB-B');
  });

  test('tenant B user sees only tenant B employees', async () => {
    const res = await request(app).get('/api/employees').set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(200);
    const names = res.body.map((e) => e.name);
    expect(names).toContain('BOB-B');
    expect(names).not.toContain('ALICE-A');
  });
});
```

- [ ] **Step 2: Run the integration test**

Run from project root:
```bash
docker-compose run --rm -e INTEGRATION=1 backend npx jest tests/integration/crossTenantLeak.test.js
```
Expected: PASS (2 tests).

- [ ] **Step 3: Commit**

```bash
git add backend/tests/integration/crossTenantLeak.test.js
git commit -m "test(backend): cross-tenant leak regression test"
```

---

## Phase 10 — Frontend API client + auth context

### Task 20: Axios client with JWT auto-attach

**Files:**
- Create: `frontend/src/api/client.js`

- [ ] **Step 1: Check if axios is installed**

Run: `cd frontend && node -e "require('axios'); console.log('ok')" 2>&1`
If it errors: `cd frontend && npm install axios`

- [ ] **Step 2: Create the axios client**

Create `frontend/src/api/client.js`:
```js
import axios from 'axios';

const TOKEN_KEY = 'qualpay_jwt';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '/api',
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      setToken(null);
      if (window.location.pathname !== '/login') window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
```

- [ ] **Step 3: Commit**

```bash
git add frontend/src/api/client.js frontend/package.json frontend/package-lock.json
git commit -m "feat(frontend): add axios client with JWT auto-attach and 401 redirect"
```

---

### Task 21: AuthContext + useAuth

**Files:**
- Create: `frontend/src/context/AuthContext.jsx`

- [ ] **Step 1: Create AuthContext**

Create `frontend/src/context/AuthContext.jsx`:
```jsx
import React, { createContext, useContext, useState } from 'react';
import api, { setToken, getToken } from '../api/client';

const AuthContext = createContext(null);

const USER_KEY = 'qualpay_user';
const TENANT_KEY = 'qualpay_tenant';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  });
  const [tenant, setTenant] = useState(() => {
    const raw = localStorage.getItem(TENANT_KEY);
    return raw ? JSON.parse(raw) : null;
  });

  const persistUser = (u) => {
    setUser(u);
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u));
    else localStorage.removeItem(USER_KEY);
  };
  const persistTenant = (t) => {
    setTenant(t);
    if (t) localStorage.setItem(TENANT_KEY, JSON.stringify(t));
    else localStorage.removeItem(TENANT_KEY);
  };

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    return res.data; // { token | preAuthToken, user, tenant?, tenants? }
  };

  const finalizeAuth = ({ token, user, tenant }) => {
    setToken(token);
    persistUser(user);
    if (tenant) persistTenant(tenant);
  };

  const selectTenant = async (tenantId) => {
    const res = await api.post('/auth/select-tenant', { tenantId });
    finalizeAuth(res.data);
    return res.data;
  };

  const switchTenant = selectTenant;

  const logout = () => {
    setToken(null);
    persistUser(null);
    persistTenant(null);
  };

  return (
    <AuthContext.Provider value={{
      user, tenant,
      login, finalizeAuth, selectTenant, switchTenant, logout,
      isAuthenticated: !!getToken(),
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/context/AuthContext.jsx
git commit -m "feat(frontend): add AuthContext with login/select-tenant/switch-tenant"
```

---

### Task 22: Replace LoginScreen with real email/password flow

**Files:**
- Modify: `frontend/src/components/LoginScreen.jsx`

- [ ] **Step 1: Rewrite LoginScreen**

Replace contents of `frontend/src/components/LoginScreen.jsx`:
```jsx
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';

export default function LoginScreen() {
  const { login, finalizeAuth } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const data = await login(email, password);
      if (data.token && data.tenant) {
        finalizeAuth(data);
        navigate('/');
      } else if (data.token && data.tenants) {
        finalizeAuth({ token: data.token, user: data.user });
        navigate('/select-tenant', { state: { tenants: data.tenants, isSuperAdmin: true } });
      } else if (data.preAuthToken) {
        finalizeAuth({ token: data.preAuthToken, user: data.user });
        navigate('/select-tenant', { state: { tenants: data.tenants } });
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <div style={{ maxWidth: 360, margin: '4rem auto', padding: '1rem' }}>
      <h2>Sign in</h2>
      <form onSubmit={onSubmit}>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </label>
        {error && <div role="alert" style={{ color: 'crimson' }}>{error}</div>}
        <button type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/LoginScreen.jsx
git commit -m "feat(frontend): real email/password login replacing role stub"
```

---

### Task 23: TenantPicker screen

**Files:**
- Create: `frontend/src/components/TenantPicker.jsx`

- [ ] **Step 1: Create TenantPicker**

Create `frontend/src/components/TenantPicker.jsx`:
```jsx
import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function TenantPicker() {
  const { selectTenant } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const tenants = state?.tenants || [];

  const pick = async (tenantId) => {
    try {
      await selectTenant(tenantId);
      navigate('/');
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to select tenant');
    }
  };

  return (
    <div style={{ maxWidth: 480, margin: '4rem auto' }}>
      <h2>Select a tenant</h2>
      {tenants.length === 0 && <p>No tenants available.</p>}
      <ul style={{ listStyle: 'none', padding: 0 }}>
        {tenants.map((t) => (
          <li key={t.id} style={{ padding: '0.5rem 0', borderBottom: '1px solid #eee' }}>
            <button onClick={() => pick(t.id)}>
              {t.name} {t.status !== 'active' && `(${t.status})`}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/TenantPicker.jsx
git commit -m "feat(frontend): add tenant picker screen"
```

---

### Task 24: TenantSwitcher header component

**Files:**
- Create: `frontend/src/components/TenantSwitcher.jsx`

- [ ] **Step 1: Create TenantSwitcher**

Create `frontend/src/components/TenantSwitcher.jsx`:
```jsx
import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/client';
import { useQueryClient } from '@tanstack/react-query';

export default function TenantSwitcher() {
  const { user, tenant, switchTenant } = useAuth();
  const [tenants, setTenants] = useState([]);
  const qc = useQueryClient();

  useEffect(() => {
    if (!user?.isSuperAdmin) return;
    api.get('/admin/tenants').then((r) => setTenants(r.data)).catch(() => {});
  }, [user]);

  const multi = user?.isSuperAdmin || tenants.length > 1;
  if (!multi) return null;

  const onChange = async (e) => {
    const newId = e.target.value;
    if (!newId || newId === tenant?.id) return;
    await switchTenant(newId);
    qc.clear();
    window.location.reload();
  };

  return (
    <select value={tenant?.id || ''} onChange={onChange} aria-label="Active tenant">
      <option value="">— Platform mode —</option>
      {tenants.map((t) => (
        <option key={t.id} value={t.id}>{t.name}</option>
      ))}
    </select>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/TenantSwitcher.jsx
git commit -m "feat(frontend): add TenantSwitcher header dropdown"
```

---

### Task 25: Scope TanStack Query keys to active tenant

**Files:**
- Modify: `frontend/src/hooks/useEmployees.js`
- Modify: `frontend/src/hooks/useShifts.js`
- Modify: any other hook files under `frontend/src/hooks/` that use `useQuery`

**Why:** A query cached under `['employees']` would be reused across tenant switches — leaking Tenant A data into Tenant B's UI. Adding `tenantId` to the query key fixes this; `queryClient.clear()` on switch (Task 24) is the backstop.

**Pattern to apply in every hook:**

Before:
```js
useQuery({ queryKey: ['employees'], queryFn: ... })
```

After:
```js
const { tenant } = useAuth();
useQuery({ queryKey: ['employees', tenant?.id], queryFn: ..., enabled: !!tenant?.id })
```

- [ ] **Step 1: Update useEmployees.js** — import `useAuth`, add `tenant?.id` to every `queryKey`, set `enabled: !!tenant?.id` where appropriate.

- [ ] **Step 2: Update useShifts.js** — same pattern.

- [ ] **Step 3: Grep for any other hook files using `useQuery`/`useMutation` and update them**

Run: `cd frontend && grep -rn 'useQuery\|useMutation' src/hooks/`
For each file listed, apply the pattern above.

- [ ] **Step 4: Commit**

```bash
git add frontend/src/hooks/
git commit -m "feat(frontend): scope TanStack Query keys to active tenant"
```

---

### Task 26: Wire new routes in App.jsx

**Files:**
- Modify: `frontend/src/App.jsx`

**Why:** Add `/login`, `/select-tenant`, `/admin/tenants`, `/admin/users` routes. Wrap the app in `AuthProvider`. Gate authenticated routes behind a redirect-to-/login check.

- [ ] **Step 1: Read current App.jsx to preserve existing routing**

Run: `cd frontend && head -120 src/App.jsx` (for your own reference before editing).

- [ ] **Step 2: Update App.jsx**

Add imports at the top:
```jsx
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navigate } from 'react-router-dom';
import LoginScreen from './components/LoginScreen';
import TenantPicker from './components/TenantPicker';
import TenantsList from './components/admin/TenantsList';
import UsersList from './components/admin/UsersList';
```

Add a `RequireAuth` wrapper:
```jsx
function RequireAuth({ children }) {
  const { isAuthenticated, tenant, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!tenant && !user?.isSuperAdmin) return <Navigate to="/login" replace />;
  return children;
}
```

Wrap the existing route tree with `<AuthProvider>` at the top, and inside the `<Routes>` add:
```jsx
<Route path="/login" element={<LoginScreen />} />
<Route path="/select-tenant" element={<TenantPicker />} />
<Route path="/admin/tenants" element={<RequireAuth><TenantsList /></RequireAuth>} />
<Route path="/admin/users" element={<RequireAuth><UsersList /></RequireAuth>} />
```
Also wrap every existing authenticated route's element in `<RequireAuth>...</RequireAuth>`.

- [ ] **Step 3: Commit**

```bash
git add frontend/src/App.jsx
git commit -m "feat(frontend): wire auth provider and new routes"
```

---

### Task 27: Super Admin UI — Tenants list + New tenant form

**Files:**
- Create: `frontend/src/components/admin/TenantsList.jsx`

- [ ] **Step 1: Create TenantsList**

Create `frontend/src/components/admin/TenantsList.jsx`:
```jsx
import React, { useEffect, useState } from 'react';
import api from '../../api/client';

export default function TenantsList() {
  const [tenants, setTenants] = useState([]);
  const [form, setForm] = useState({ name: '', businessType: '', currency: 'USD', timezone: 'UTC', ownerEmail: '', ownerPassword: '', ownerFullName: '' });
  const [error, setError] = useState(null);

  const load = () => api.get('/admin/tenants').then((r) => setTenants(r.data));
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/admin/tenants', form);
      setForm({ name: '', businessType: '', currency: 'USD', timezone: 'UTC', ownerEmail: '', ownerPassword: '', ownerFullName: '' });
      load();
    } catch (err) {
      setError(err.response?.data?.error || 'Create failed');
    }
  };

  return (
    <div style={{ padding: '2rem' }}>
      <h2>Tenants</h2>
      <table border="1" cellPadding="8" style={{ marginBottom: '2rem', borderCollapse: 'collapse' }}>
        <thead><tr><th>Name</th><th>Schema</th><th>Status</th><th>Created</th></tr></thead>
        <tbody>
          {tenants.map((t) => (
            <tr key={t.id}><td>{t.name}</td><td>{t.schemaName}</td><td>{t.status}</td><td>{new Date(t.createdAt).toLocaleString()}</td></tr>
          ))}
        </tbody>
      </table>

      <h3>Provision new tenant</h3>
      <form onSubmit={submit} style={{ display: 'grid', gap: '0.5rem', maxWidth: 480 }}>
        <input placeholder="Name (e.g. Acme Corp)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
        <input placeholder="Business type" value={form.businessType} onChange={(e) => setForm({ ...form, businessType: e.target.value })} />
        <input placeholder="Currency" value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value })} />
        <input placeholder="Timezone" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} />
        <hr />
        <input placeholder="Initial owner full name" value={form.ownerFullName} onChange={(e) => setForm({ ...form, ownerFullName: e.target.value })} />
        <input type="email" placeholder="Initial owner email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
        <input type="password" placeholder="Initial owner password" value={form.ownerPassword} onChange={(e) => setForm({ ...form, ownerPassword: e.target.value })} />
        {error && <div role="alert" style={{ color: 'crimson' }}>{error}</div>}
        <button type="submit">Create tenant</button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/admin/TenantsList.jsx
git commit -m "feat(frontend): super admin tenants list + provisioning form"
```

---

### Task 28: Super Admin UI — Users list

**Files:**
- Create: `frontend/src/components/admin/UsersList.jsx`

- [ ] **Step 1: Create UsersList**

Create `frontend/src/components/admin/UsersList.jsx`:
```jsx
import React, { useEffect, useState } from 'react';
import api from '../../api/client';

export default function UsersList() {
  const [users, setUsers] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [form, setForm] = useState({ email: '', password: '', fullName: '', isSuperAdmin: false, tenantIds: [] });
  const [error, setError] = useState(null);

  const load = () => {
    api.get('/admin/users').then((r) => setUsers(r.data));
    api.get('/admin/tenants').then((r) => setTenants(r.data));
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await api.post('/admin/users', form);
      setForm({ email: '', password: '', fullName: '', isSuperAdmin: false, tenantIds: [] });
      load();
    } catch (err) { setError(err.response?.data?.error || 'Create failed'); }
  };

  const resetPassword = async (id) => {
    const p = prompt('New password');
    if (!p) return;
    await api.post(`/admin/users/${id}/password`, { password: p });
    alert('Password reset.');
  };

  return (
    <div style={{ padding: '2rem' }}>
      <h2>Users</h2>
      <table border="1" cellPadding="8" style={{ borderCollapse: 'collapse', marginBottom: '2rem' }}>
        <thead><tr><th>Email</th><th>Name</th><th>Super?</th><th>Created</th><th></th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.email}</td>
              <td>{u.fullName}</td>
              <td>{u.isSuperAdmin ? 'Yes' : ''}</td>
              <td>{new Date(u.createdAt).toLocaleString()}</td>
              <td><button onClick={() => resetPassword(u.id)}>Reset pw</button></td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Create user</h3>
      <form onSubmit={submit} style={{ display: 'grid', gap: '0.5rem', maxWidth: 480 }}>
        <input placeholder="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
        <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
        <input type="password" placeholder="Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
        <label>
          <input type="checkbox" checked={form.isSuperAdmin} onChange={(e) => setForm({ ...form, isSuperAdmin: e.target.checked })} />
          Super admin
        </label>
        <fieldset>
          <legend>Tenant memberships</legend>
          {tenants.map((t) => (
            <label key={t.id} style={{ display: 'block' }}>
              <input
                type="checkbox"
                checked={form.tenantIds.includes(t.id)}
                onChange={(e) => {
                  const next = e.target.checked
                    ? [...form.tenantIds, t.id]
                    : form.tenantIds.filter((id) => id !== t.id);
                  setForm({ ...form, tenantIds: next });
                }}
              /> {t.name}
            </label>
          ))}
        </fieldset>
        {error && <div role="alert" style={{ color: 'crimson' }}>{error}</div>}
        <button type="submit">Create user</button>
      </form>
    </div>
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add frontend/src/components/admin/UsersList.jsx
git commit -m "feat(frontend): super admin users list with CRUD"
```

---

## Phase 11 — Smoke test

### Task 29: End-to-end manual smoke test

**Files:** none — operational verification.

- [ ] **Step 1: Full restart**

Run: `docker-compose down && docker-compose up -d --build`

- [ ] **Step 2: Log in as ShopKiraana Owner**

Navigate to the web app, sign in with `owner@shopkiraana.local` / `ChangeMeOwner123!`. Verify every existing screen (Employees, Shifts, Purchases, Invoice History, etc.) loads the same data as before migration.

- [ ] **Step 3: Log in as Super Admin**

Sign out, sign in with `superadmin@qualsharp.local` / `ChangeMeSuper123!`. Expect to land on `/select-tenant` showing ShopKiraana LLC. Select it — verify same data visible.

- [ ] **Step 4: Provision a second tenant via back-office**

Navigate to `/admin/tenants`. Create `Test Cafe` with initial owner `owner@testcafe.local` / `Pass123!`. Verify it appears in the list.

- [ ] **Step 5: Confirm isolation**

Sign out, sign in as `owner@testcafe.local`. Expect to see empty Employees, Shifts, etc. — not ShopKiraana data.

- [ ] **Step 6: Confirm switcher (Super Admin)**

Sign out, sign back in as super admin. Use the TenantSwitcher dropdown to move between `ShopKiraana LLC` and `Test Cafe`. Verify data visible matches the selected tenant.

- [ ] **Step 7: Confirm in-tenant roles unchanged**

Inside ShopKiraana, verify the Roles screen still shows the existing Admin role with its privileges. Verify any existing role/privilege workflow (e.g., editing a privilege) still works.

- [ ] **Step 8: Document results**

Run: `docker-compose exec db psql -U qualpay -d qualpay -c "\dn" -c "SELECT count(*) FROM public.users" -c "SELECT count(*) FROM public.tenants"`
Capture the output in the PR description as evidence.

---

## Phase 12 — Playwright E2E tests (quality gate)

**Prerequisite:** Phases 0–11 must be complete. Playwright tests exercise the full stack and require a running backend + frontend.

**Goal:** Durable `.spec.ts` files covering auth, tenant isolation, super-admin provisioning, ShopKiraana data preservation, and existing-feature regression. Plus a final agent-driven Playwright MCP exploratory run.

**Test stack strategy:** The tests spin up a dedicated docker-compose stack (`docker-compose.test.yml`) with an isolated test database. Each run: start → migrate → seed → tests → teardown. Tests never run against the dev database.

---

### Task 30: Playwright scaffold + test stack

**Files:**
- Create: `e2e/package.json`
- Create: `e2e/playwright.config.ts`
- Create: `e2e/.gitignore`
- Create: `docker-compose.test.yml`
- Create: `e2e/README.md`

- [ ] **Step 1: Initialize Playwright project**

Run from repo root:
```bash
mkdir -p e2e
cd e2e
npm init -y
npm install --save-dev @playwright/test typescript @types/node
npx playwright install --with-deps chromium
```

- [ ] **Step 2: Create Playwright config**

Create `e2e/playwright.config.ts`:
```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  globalSetup: './globalSetup.ts',
  globalTeardown: './globalTeardown.ts',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:5174',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
```

- [ ] **Step 3: Create test docker-compose stack**

Create `docker-compose.test.yml` (at repo root):
```yaml
services:
  db-test:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: qualpay
      POSTGRES_PASSWORD: qualpay123
      POSTGRES_DB: qualpay_test
    ports: ["55432:5432"]
    tmpfs: ["/var/lib/postgresql/data"]  # ephemeral — no persistence between runs
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U qualpay -d qualpay_test"]
      interval: 2s
      timeout: 2s
      retries: 30

  backend-test:
    build: ./backend
    environment:
      DB_HOST: db-test
      DB_PORT: 5432
      DB_USER: qualpay
      DB_PASSWORD: qualpay123
      DB_NAME: qualpay_test
      PORT: 3001
      JWT_SECRET: e2e-test-secret
      SUPER_ADMIN_EMAIL: superadmin@e2e.local
      SUPER_ADMIN_PASSWORD: E2eSuper123!
      SHOPKIRAANA_OWNER_EMAIL: owner@shopkiraana.e2e
      SHOPKIRAANA_OWNER_PASSWORD: E2eOwner123!
    ports: ["53001:3001"]
    depends_on:
      db-test:
        condition: service_healthy

  frontend-test:
    build: ./frontend
    environment:
      VITE_API_BASE: http://localhost:53001/api
    ports: ["55174:80"]
    depends_on:
      - backend-test
```

- [ ] **Step 4: Add scripts to e2e/package.json**

Edit `e2e/package.json` so `scripts` contains:
```json
"scripts": {
  "test": "playwright test",
  "test:ui": "playwright test --ui",
  "test:headed": "playwright test --headed",
  "stack:up": "docker-compose -f ../docker-compose.test.yml up -d --build",
  "stack:down": "docker-compose -f ../docker-compose.test.yml down -v",
  "stack:logs": "docker-compose -f ../docker-compose.test.yml logs -f"
}
```

- [ ] **Step 5: Create .gitignore**

Create `e2e/.gitignore`:
```
node_modules/
test-results/
playwright-report/
blob-report/
.env.local
```

- [ ] **Step 6: Create README**

Create `e2e/README.md`:
```markdown
# E2E Tests

Playwright end-to-end tests for the multi-tenant QualPay stack.

## Run

```bash
cd e2e
npm run stack:up      # spin up isolated test DB + backend + frontend (ports 53001/55174)
npm test              # run Playwright suite
npm run stack:down    # teardown
```

## Structure

- `playwright.config.ts` — Playwright configuration
- `globalSetup.ts` — starts the stack, runs migration, seeds fixtures via API
- `globalTeardown.ts` — tears down the stack
- `tests/` — `.spec.ts` test files
- `fixtures/` — shared helpers (login, API calls, data setup)

## Test stack

A dedicated docker-compose stack (`../docker-compose.test.yml`) with an ephemeral tmpfs-backed Postgres — no persistence between runs, fully isolated from dev.
```

- [ ] **Step 7: Commit**

```bash
git add e2e/ docker-compose.test.yml
git commit -m "chore(e2e): scaffold Playwright test stack and config"
```

---

### Task 31: globalSetup + fixtures

**Files:**
- Create: `e2e/globalSetup.ts`
- Create: `e2e/globalTeardown.ts`
- Create: `e2e/fixtures/api.ts`
- Create: `e2e/fixtures/auth.ts`
- Create: `e2e/tsconfig.json`

**Why:** Before any test runs, we need deterministic state: test DB migrated, Super Admin created, ShopKiraana tenant populated, a second Test Cafe tenant provisioned. `globalSetup` does this once per run via API calls.

- [ ] **Step 1: Create tsconfig**

Create `e2e/tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "commonjs",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "types": ["node"]
  },
  "include": ["**/*.ts"]
}
```

- [ ] **Step 2: Create api fixture**

Create `e2e/fixtures/api.ts`:
```ts
const API = process.env.E2E_API_BASE || 'http://localhost:53001/api';

export async function login(email: string, password: string) {
  const res = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`login failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function adminCreateTenant(token: string, body: any) {
  const res = await fetch(`${API}/admin/tenants`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`create tenant failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function adminCreateUser(token: string, body: any) {
  const res = await fetch(`${API}/admin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`create user failed: ${res.status} ${await res.text()}`);
  return res.json();
}

export async function waitForHealth(maxMs = 120_000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < maxMs) {
    try {
      const res = await fetch(`${API}/health`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('backend did not become healthy within timeout');
}
```

- [ ] **Step 3: Create auth fixture (browser-side)**

Create `e2e/fixtures/auth.ts`:
```ts
import { Page, expect } from '@playwright/test';

export async function uiLogin(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: /sign in/i }).click();
}

export async function uiLogout(page: Page) {
  // Clear localStorage to simulate logout (adjust once a logout button exists)
  await page.evaluate(() => {
    localStorage.removeItem('qualpay_jwt');
    localStorage.removeItem('qualpay_user');
    localStorage.removeItem('qualpay_tenant');
  });
  await page.goto('/login');
}

export const USERS = {
  superAdmin: { email: 'superadmin@e2e.local', password: 'E2eSuper123!' },
  shopKiraanaOwner: { email: 'owner@shopkiraana.e2e', password: 'E2eOwner123!' },
  testCafeOwner: { email: 'owner@testcafe.e2e', password: 'E2eCafe123!' },
};
```

- [ ] **Step 4: Create globalSetup**

Create `e2e/globalSetup.ts`:
```ts
import { execFileSync } from 'child_process';
import path from 'path';
import { waitForHealth, login, adminCreateTenant } from './fixtures/api';
import { USERS } from './fixtures/auth';

const COMPOSE_FILE = path.resolve(__dirname, '..', 'docker-compose.test.yml');

async function run() {
  console.log('[e2e] starting test stack…');
  execFileSync('docker-compose', ['-f', COMPOSE_FILE, 'up', '-d', '--build'], { stdio: 'inherit' });

  console.log('[e2e] waiting for backend health…');
  await waitForHealth();

  console.log('[e2e] running migration inside backend container…');
  execFileSync('docker-compose', ['-f', COMPOSE_FILE, 'exec', '-T', 'backend-test', 'npm', 'run', 'migrate:multi-tenant'], { stdio: 'inherit' });

  console.log('[e2e] backend ready; provisioning Test Cafe tenant…');
  const superAdminLogin = await login(USERS.superAdmin.email, USERS.superAdmin.password);
  await adminCreateTenant(superAdminLogin.token, {
    name: 'Test Cafe',
    businessType: 'cafe',
    currency: 'USD',
    timezone: 'UTC',
    ownerEmail: USERS.testCafeOwner.email,
    ownerPassword: USERS.testCafeOwner.password,
    ownerFullName: 'Test Cafe Owner',
  });

  console.log('[e2e] setup complete.');
}

export default run;
```

- [ ] **Step 5: Create globalTeardown**

Create `e2e/globalTeardown.ts`:
```ts
import { execFileSync } from 'child_process';
import path from 'path';

const COMPOSE_FILE = path.resolve(__dirname, '..', 'docker-compose.test.yml');

async function run() {
  if (process.env.E2E_KEEP_STACK === '1') {
    console.log('[e2e] keeping stack alive (E2E_KEEP_STACK=1)');
    return;
  }
  console.log('[e2e] tearing down test stack…');
  execFileSync('docker-compose', ['-f', COMPOSE_FILE, 'down', '-v'], { stdio: 'inherit' });
}

export default run;
```

- [ ] **Step 6: Verify setup parses**

Run: `cd e2e && npx tsc --noEmit`
Expected: exits 0 with no errors.

- [ ] **Step 7: Commit**

```bash
git add e2e/
git commit -m "chore(e2e): globalSetup/teardown and shared fixtures"
```

---

### Task 32: Auth flow E2E tests

**Files:**
- Create: `e2e/tests/auth.spec.ts`

- [ ] **Step 1: Write auth test**

Create `e2e/tests/auth.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { uiLogin, USERS } from '../fixtures/auth';

test.describe('auth flow', () => {
  test('single-tenant owner logs in and lands on dashboard', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page).not.toHaveURL(/\/select-tenant/);
  });

  test('super admin logs in and lands on tenant picker', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await expect(page).toHaveURL(/\/select-tenant/);
    await expect(page.getByText('ShopKiraana LLC')).toBeVisible();
    await expect(page.getByText('Test Cafe')).toBeVisible();
  });

  test('wrong password shows error, stays on login', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, 'wrong-password');
    await expect(page.getByRole('alert')).toContainText(/invalid credentials/i);
    await expect(page).toHaveURL(/\/login/);
  });

  test('unknown email shows error, does not leak existence', async ({ page }) => {
    await uiLogin(page, 'nobody@example.com', 'anything');
    await expect(page.getByRole('alert')).toContainText(/invalid credentials/i);
  });
});
```

- [ ] **Step 2: Run the test**

Run from `e2e/`:
```bash
npm test -- tests/auth.spec.ts
```
Expected: 4 tests pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/tests/auth.spec.ts
git commit -m "test(e2e): auth flow (login, tenant picker, error paths)"
```

---

### Task 33: ShopKiraana data preservation E2E test

**Files:**
- Create: `e2e/tests/dataPreservation.spec.ts`

**Why:** The single most important E2E test — proves the migration preserved all existing data and the owner can use the app exactly as before.

- [ ] **Step 1: Capture pre-migration row counts (one-time reference)**

This test compares the UI-visible row counts against known values. If your dev DB has specific seeded counts, hard-code them here; otherwise fetch them via API at setup time.

Create `e2e/tests/dataPreservation.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { uiLogin, USERS } from '../fixtures/auth';
import { login } from '../fixtures/api';

test.describe('ShopKiraana data preservation', () => {
  test.beforeAll(async () => {
    // Sanity: the owner can authenticate
    await login(USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
  });

  test('Employees screen shows migrated employee records', async ({ page, request }) => {
    // Baseline via API
    const auth = await login(USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    const apiRes = await request.get('http://localhost:53001/api/employees', {
      headers: { Authorization: `Bearer ${auth.token}` },
    });
    const employees = await apiRes.json();
    expect(employees.length).toBeGreaterThan(0);

    // UI should render at least the same count
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await page.goto('/employees');
    // Wait for the table to populate — adapt selector once the screen is rebuilt in Phase 10/11
    await expect(page.locator('table tbody tr, [data-testid="employee-row"]').first()).toBeVisible({ timeout: 15_000 });
    const uiRows = await page.locator('table tbody tr, [data-testid="employee-row"]').count();
    expect(uiRows).toBeGreaterThanOrEqual(employees.length);
  });

  test('Shifts, Purchases, and Invoice History screens render without error', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    for (const route of ['/shifts', '/purchases', '/invoice-history']) {
      await page.goto(route);
      // No error screen, no "Not found", no unauthorized redirect
      await expect(page).toHaveURL(new RegExp(route.replace('/', '\\/')));
      await expect(page.getByText(/not found/i)).not.toBeVisible();
      await expect(page.getByText(/unauthorized/i)).not.toBeVisible();
    }
  });
});
```

- [ ] **Step 2: Run the test**

Run from `e2e/`: `npm test -- tests/dataPreservation.spec.ts`
Expected: 2 tests pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/tests/dataPreservation.spec.ts
git commit -m "test(e2e): ShopKiraana data preservation (existing rows survive migration)"
```

---

### Task 34: Super Admin provisioning E2E test

**Files:**
- Create: `e2e/tests/superAdmin.spec.ts`

- [ ] **Step 1: Write the test**

Create `e2e/tests/superAdmin.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { uiLogin, USERS } from '../fixtures/auth';

test.describe('super admin provisioning', () => {
  test('super admin can provision a new tenant via back-office', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await expect(page).toHaveURL(/\/select-tenant/);

    await page.goto('/admin/tenants');
    await expect(page.getByRole('heading', { name: /tenants/i })).toBeVisible();
    await expect(page.getByText('ShopKiraana LLC')).toBeVisible();
    await expect(page.getByText('Test Cafe')).toBeVisible();

    const uniqueName = `Bistro ${Date.now()}`;
    await page.getByPlaceholder(/name \(e\.g\./i).fill(uniqueName);
    await page.getByPlaceholder(/business type/i).fill('bistro');
    await page.getByPlaceholder(/initial owner full name/i).fill('Bistro Owner');
    await page.getByPlaceholder(/initial owner email/i).fill(`owner-${Date.now()}@bistro.e2e`);
    await page.getByPlaceholder(/initial owner password/i).fill('BistroPass123!');
    await page.getByRole('button', { name: /create tenant/i }).click();

    await expect(page.getByText(uniqueName)).toBeVisible();
  });

  test('super admin can create a user and assign memberships', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await page.goto('/admin/users');
    await expect(page.getByRole('heading', { name: /users/i })).toBeVisible();

    const email = `manager-${Date.now()}@testcafe.e2e`;
    await page.getByPlaceholder(/full name/i).fill('Test Manager');
    await page.getByPlaceholder(/email/i).fill(email);
    await page.getByPlaceholder(/password/i).fill('Manager123!');
    await page.getByLabel(/Test Cafe/i).check();
    await page.getByRole('button', { name: /create user/i }).click();

    await expect(page.getByText(email)).toBeVisible();
  });
});
```

- [ ] **Step 2: Run**

Run: `cd e2e && npm test -- tests/superAdmin.spec.ts`
Expected: 2 tests pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/tests/superAdmin.spec.ts
git commit -m "test(e2e): super admin tenant + user provisioning"
```

---

### Task 35: Cross-tenant UI isolation E2E test

**Files:**
- Create: `e2e/tests/crossTenantIsolation.spec.ts`

**Why:** Highest-value security test at the UI layer. If this passes, multi-tenant isolation works end-to-end.

- [ ] **Step 1: Write the test**

Create `e2e/tests/crossTenantIsolation.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { uiLogin, USERS, uiLogout } from '../fixtures/auth';
import { login } from '../fixtures/api';

const API = 'http://localhost:53001/api';

async function apiCreateEmployee(token: string, name: string) {
  const res = await fetch(`${API}/employees`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ name, department: 'e2e', designation: 'e2e', type: 'hourly', rate: 1, frequency: 'hourly' }),
  });
  if (!res.ok) throw new Error(`create employee failed: ${res.status} ${await res.text()}`);
  return res.json();
}

test.describe.serial('cross-tenant isolation at UI level', () => {
  let aliceName: string;
  let bobName: string;

  test.beforeAll(async () => {
    aliceName = `ALICE-${Date.now()}`;
    bobName = `BOB-${Date.now()}`;

    const shopKiraana = await login(USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await apiCreateEmployee(shopKiraana.token, aliceName);

    const testCafe = await login(USERS.testCafeOwner.email, USERS.testCafeOwner.password);
    await apiCreateEmployee(testCafe.token, bobName);
  });

  test('ShopKiraana owner sees ALICE but NOT BOB', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await page.goto('/employees');
    await expect(page.getByText(aliceName)).toBeVisible();
    await expect(page.getByText(bobName)).not.toBeVisible();
  });

  test('Test Cafe owner sees BOB but NOT ALICE', async ({ page }) => {
    await uiLogin(page, USERS.testCafeOwner.email, USERS.testCafeOwner.password);
    await page.goto('/employees');
    await expect(page.getByText(bobName)).toBeVisible();
    await expect(page.getByText(aliceName)).not.toBeVisible();
  });

  test('Super Admin switching tenants reveals correct data', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    // From tenant picker, pick ShopKiraana
    await page.getByRole('button', { name: /ShopKiraana LLC/i }).click();
    await page.goto('/employees');
    await expect(page.getByText(aliceName)).toBeVisible();
    await expect(page.getByText(bobName)).not.toBeVisible();

    // Switch via dropdown to Test Cafe
    const switcher = page.getByLabel(/active tenant/i);
    await switcher.selectOption({ label: 'Test Cafe' });
    // App reloads on switch (per TenantSwitcher impl)
    await page.waitForURL(/\/(employees|)/);
    await page.goto('/employees');
    await expect(page.getByText(bobName)).toBeVisible();
    await expect(page.getByText(aliceName)).not.toBeVisible();
  });

  test('Direct URL access to cross-tenant resource returns 404', async ({ page, request }) => {
    // Get a ShopKiraana employee ID
    const shopKiraana = await login(USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    const empRes = await request.get(`${API}/employees`, {
      headers: { Authorization: `Bearer ${shopKiraana.token}` },
    });
    const employees = await empRes.json();
    const aliceId = employees.find((e: any) => e.name === aliceName)?.id;
    expect(aliceId).toBeTruthy();

    // Try to fetch it as Test Cafe owner — should 404 (not leak existence via 403)
    const testCafe = await login(USERS.testCafeOwner.email, USERS.testCafeOwner.password);
    const crossRes = await request.get(`${API}/employees/${aliceId}`, {
      headers: { Authorization: `Bearer ${testCafe.token}` },
    });
    expect(crossRes.status()).toBe(404);
  });
});
```

- [ ] **Step 2: Run**

Run: `cd e2e && npm test -- tests/crossTenantIsolation.spec.ts`
Expected: 4 tests pass.

- [ ] **Step 3: Commit**

```bash
git add e2e/tests/crossTenantIsolation.spec.ts
git commit -m "test(e2e): cross-tenant UI isolation (the critical security test)"
```

---

### Task 36: Existing features regression suite

**Files:**
- Create: `e2e/tests/regressionExistingFeatures.spec.ts`

**Why:** Broad sweep to catch any route/screen that was silently broken by the `withTx` threading in Task 17 or the middleware changes. Not exhaustive assertions — just "page loads and shows data, no console errors, no unauthorized redirect".

- [ ] **Step 1: Write the test**

Create `e2e/tests/regressionExistingFeatures.spec.ts`:
```ts
import { test, expect } from '@playwright/test';
import { uiLogin, USERS } from '../fixtures/auth';

const ROUTES = [
  '/',                    // AdminDashboard or similar
  '/employees',
  '/shifts',
  '/time-tracking',
  '/payroll',
  '/reports',
  '/inventory',
  '/purchases',
  '/invoice-history',
  '/roles',
  '/settings',
];

test.describe('existing features regression', () => {
  for (const route of ROUTES) {
    test(`screen renders without error: ${route}`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(err.message));

      await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
      await page.goto(route);

      // No redirect to login
      await expect(page).not.toHaveURL(/\/login/);
      // No error markers in the UI
      await expect(page.getByText(/something went wrong|internal server error|unauthorized|not found/i)).not.toBeVisible();
      // No console errors other than benign noise (adjust filter if needed)
      const fatalErrors = consoleErrors.filter((e) => !/favicon|sourcemap/i.test(e));
      expect(fatalErrors, `console errors on ${route}: ${fatalErrors.join('\n')}`).toHaveLength(0);
    });
  }
});
```

- [ ] **Step 2: Run**

Run: `cd e2e && npm test -- tests/regressionExistingFeatures.spec.ts`
Expected: all routes in the list pass. Adjust `ROUTES` list if some paths don't exist in this app — the goal is "every existing screen loads for the ShopKiraana owner".

- [ ] **Step 3: Commit**

```bash
git add e2e/tests/regressionExistingFeatures.spec.ts
git commit -m "test(e2e): regression suite across all existing screens"
```

---

### Task 37: Run the full Playwright suite end-to-end

**Files:** none (operational)

- [ ] **Step 1: Stand up stack and run full suite**

Run from `e2e/`:
```bash
npm run stack:up
npm test
```
Expected: all tests from Tasks 32–36 pass.

- [ ] **Step 2: Review Playwright HTML report**

Run: `cd e2e && npx playwright show-report`
Scan for any failures, flaky tests, or slow tests. Fix flakiness by adding deterministic waits or adjusting selectors.

- [ ] **Step 3: Tear down**

Run: `cd e2e && npm run stack:down`

- [ ] **Step 4: Commit any fixes**

If you had to adjust selectors or timing, commit those changes:
```bash
git add e2e/
git commit -m "fix(e2e): stabilize selectors / timing in Playwright suite"
```

---

### Task 38: Agent-driven Playwright MCP exploratory run

**Files:**
- Create: `e2e/EXPLORATORY-RUN-NOTES.md`

**Why:** Durable .spec.ts files can only assert what you thought to check. A live agent-driven run through the app with Playwright MCP catches things the deterministic suite misses: visual glitches, dead-end flows, confusing empty states, unexpected reloads, race conditions that don't reproduce reliably.

- [ ] **Step 1: Stand up a persistent test stack**

Run: `cd e2e && E2E_KEEP_STACK=1 npm run stack:up` (or `npm run stack:up` standalone — doesn't need teardown for this task).

- [ ] **Step 2: Run agent-driven exploratory flow**

Using the Playwright MCP server, drive through these flows manually and record observations:
1. Sign in as ShopKiraana owner → visit Employees, Shifts, Time Tracking, Payroll, Reports, Inventory, Purchases, Invoice History, Roles, Settings
2. Log out, sign in as Super Admin → browse to `/admin/tenants`, `/admin/users`
3. Provision a new test tenant via the back-office form
4. Sign out, sign in as the new tenant's owner → verify empty state is sensible (no ShopKiraana data leaks)
5. Sign in as Super Admin again → switch between tenants using the dropdown, confirm data changes
6. Suspend a tenant via API (or back-office if implemented), verify that tenant's owner can no longer log in

- [ ] **Step 3: Record findings**

Create `e2e/EXPLORATORY-RUN-NOTES.md` with:
- Date of run
- Platform (browser version, OS)
- For each flow: what worked, what didn't, any surprising behavior, screenshots if helpful
- A summary: "release-ready" or "issues found — see below"

- [ ] **Step 4: File follow-up issues for anything broken**

If the exploratory run surfaced issues, they go in the PR description or separate tickets — do NOT block merge on cosmetic issues, but DO block on correctness/security issues (e.g., cross-tenant data leaking anywhere).

- [ ] **Step 5: Commit notes**

```bash
git add e2e/EXPLORATORY-RUN-NOTES.md
git commit -m "docs(e2e): exploratory run notes from agent-driven Playwright MCP session"
```

---

## Spec Coverage

| Spec section | Tasks that implement it |
|---|---|
| §2 Decisions summary | Phases 1–10 collectively |
| §3 Architecture (request lifecycle, search_path switching) | Tasks 11, 12, 16, 17 |
| §4 Data model (public.users/tenants/memberships) | Tasks 5, 6, 7, 8 |
| §5 Auth flow (login, select-tenant, switch-tenant) | Tasks 11, 15 |
| §6 Migration to ShopKiraana LLC | Tasks 13, 14 |
| §7 Backend changes | Tasks 1–19 |
| §8 Frontend changes | Tasks 20–28 |
| §9 Testing strategy — unit + integration | Tasks 2, 3, 4, 10, 11, 12, 15, 18, 19 |
| §9 Testing strategy — Playwright E2E | Tasks 30–37 |
| §9 Testing strategy — agent-driven exploratory | Task 38 |
| §10 Rollout sequence | Task 14 (dev run), Task 29 (smoke test), Task 37 (full E2E) |

## Notes for the Implementing Engineer

- **Run the migration in dev first** (Task 14). If it fails, restore from the backup and dig into the error before re-running.
- **Task 17 is the riskiest task.** You're touching every existing route file. The grep check in Step 14 is the gate — don't skip it.
- **The existing `tenantId` integer columns on domain tables become vestigial** after Task 13 drops the old `public.tenants`. Leave them in place; schema-per-tenant means the schema name is the tenant identifier, not a column.
- **Per-tenant migrations going forward**: when you add a new domain table or column, extend a helper in `tenantSchema.js` that iterates `public.tenants` and runs `Model.sync({ alter: true, schema })` per tenant.
