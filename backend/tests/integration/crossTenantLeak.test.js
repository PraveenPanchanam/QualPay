/**
 * @jest-environment node
 */
process.env.JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

const request = require('supertest');
const express = require('express');
const cors = require('cors');

// Boot a minimal app using real DB. Skip this suite if INTEGRATION=1 is not set.
const skip = process.env.INTEGRATION !== '1';
const maybeDescribe = skip ? describe.skip : describe;

maybeDescribe('cross-tenant leak regression', () => {
  let app;
  let tenantA, tenantB;
  let tokenA, tokenB;
  // Unique schema suffix so test runs don't collide with leftover state
  const SUFFIX = `_${Date.now()}`;
  const SCHEMA_A = `tenant_test_a${SUFFIX}`;
  const SCHEMA_B = `tenant_test_b${SUFFIX}`;

  // beforeAll has to create 2 tenant schemas (~12 tables each via Model.sync)
  // and 2 bcrypt-cost-12 hashes inside a single transaction. 5s is too tight
  // on a cold DB / laptop; 60s gives headroom without masking real failures.
  jest.setTimeout(60000);

  beforeAll(async () => {
    const sequelize = require('../../src/database');
    const models = require('../../src/models');
    const { User, Tenant, TenantMembership } = models;
    const { hashPassword } = require('../../src/utils/password');
    const { signAuthToken } = require('../../src/utils/jwt');

    // Extensions must exist; safe-idempotent.
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS pgcrypto');
    await sequelize.query('CREATE EXTENSION IF NOT EXISTS citext');

    // Ensure public-schema registry tables exist.
    await User.sync();
    await Tenant.sync();
    await TenantMembership.sync();

    // Create the tenant schemas. We do NOT use src/tenantSchema.js here
    // because it syncs TENANT_SCOPED_MODELS in declaration order, which
    // raises "relation <schema>.roles does not exist" when Employee (FK ->
    // roles) is synced before Role. The existing dev-DB tenant schema was
    // created via ALTER TABLE moves, not sync, so that latent ordering bug
    // is not exercised in production today. We reproduce a dependency-
    // ordered sync inline here to keep this test hermetic without patching
    // src/ code (escalation for provisioning happens on a separate task).
    const {
      Role, RolePrivilege, Vendor, ItemCatalog, Employee, Shift,
      ShiftTemplate, TimeEntry, Purchase, PurchaseItem, TenantSetting,
      ScannedFile,
    } = models;
    const ORDERED_TENANT_MODELS = [
      Role, RolePrivilege, Vendor, ItemCatalog, Employee, Shift,
      ShiftTemplate, TimeEntry, Purchase, PurchaseItem, TenantSetting,
      ScannedFile,
    ];

    async function provisionSchema(schemaName, { transaction }) {
      await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`, { transaction });
      for (const Model of ORDERED_TENANT_MODELS) {
        await Model.sync({ schema: schemaName, transaction });
      }
    }

    // Create two test tenants and two users, one each.
    await sequelize.transaction(async (tx) => {
      await provisionSchema(SCHEMA_A, { transaction: tx });
      await provisionSchema(SCHEMA_B, { transaction: tx });

      tenantA = await Tenant.create({
        name: `Test A${SUFFIX}`,
        schemaName: SCHEMA_A,
        currency: 'USD',
        timezone: 'UTC',
        status: 'active',
      }, { transaction: tx });
      tenantB = await Tenant.create({
        name: `Test B${SUFFIX}`,
        schemaName: SCHEMA_B,
        currency: 'USD',
        timezone: 'UTC',
        status: 'active',
      }, { transaction: tx });

      const uA = await User.create({
        email: `test-a${SUFFIX}@x.com`,
        passwordHash: await hashPassword('x-test-x'),
        fullName: 'A',
        isSuperAdmin: false,
      }, { transaction: tx });
      const uB = await User.create({
        email: `test-b${SUFFIX}@x.com`,
        passwordHash: await hashPassword('x-test-x'),
        fullName: 'B',
        isSuperAdmin: false,
      }, { transaction: tx });

      await TenantMembership.create({ userId: uA.id, tenantId: tenantA.id }, { transaction: tx });
      await TenantMembership.create({ userId: uB.id, tenantId: tenantB.id }, { transaction: tx });

      tokenA = signAuthToken({ userId: uA.id, tenantId: tenantA.id, isSuperAdmin: false });
      tokenB = signAuthToken({ userId: uB.id, tenantId: tenantB.id, isSuperAdmin: false });
    });

    // Seed a distinct employee in each tenant via direct schema-scoped writes.
    // Use individual raw INSERTs rather than the Employee model so we don't
    // fight the request-transaction middleware during seed.
    await sequelize.query(
      `INSERT INTO "${SCHEMA_A}"."employees" (name, department, designation, type, rate, frequency, "createdAt", "updatedAt")
       VALUES ('ALICE-A', 'a', 'a', 'hourly', 1, 'hourly', now(), now())`
    );
    await sequelize.query(
      `INSERT INTO "${SCHEMA_B}"."employees" (name, department, designation, type, rate, frequency, "createdAt", "updatedAt")
       VALUES ('BOB-B', 'b', 'b', 'hourly', 1, 'hourly', now(), now())`
    );

    // Build a minimal app mirroring production index.js wiring.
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
    // Drop test schemas + the two tenant rows + the two user rows so repeat runs are clean.
    await sequelize.query(`DROP SCHEMA IF EXISTS "${SCHEMA_A}" CASCADE`);
    await sequelize.query(`DROP SCHEMA IF EXISTS "${SCHEMA_B}" CASCADE`);
    if (tenantA && tenantB) {
      const { Tenant, User, TenantMembership } = require('../../src/models');
      await TenantMembership.destroy({ where: { tenantId: [tenantA.id, tenantB.id] } });
      await Tenant.destroy({ where: { id: [tenantA.id, tenantB.id] } });
      await User.destroy({ where: { email: [`test-a${SUFFIX}@x.com`, `test-b${SUFFIX}@x.com`] } });
    }
    await sequelize.close();
  });

  test('tenant A user sees ALICE-A but NOT BOB-B', async () => {
    const res = await request(app).get('/api/employees').set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    const names = res.body.map((e) => e.name);
    expect(names).toContain('ALICE-A');
    expect(names).not.toContain('BOB-B');
  });

  test('tenant B user sees BOB-B but NOT ALICE-A', async () => {
    const res = await request(app).get('/api/employees').set('Authorization', `Bearer ${tokenB}`);
    expect(res.status).toBe(200);
    const names = res.body.map((e) => e.name);
    expect(names).toContain('BOB-B');
    expect(names).not.toContain('ALICE-A');
  });

  test('tenant A token with tenant B data: rejected at middleware level', async () => {
    // Sign a fake token claiming user A can access tenant B. The middleware
    // should reject: userA is not a member of tenantB → 403.
    const { signAuthToken } = require('../../src/utils/jwt');
    const { User } = require('../../src/models');
    const uA = await User.findOne({ where: { email: `test-a${SUFFIX}@x.com` } });
    const spoofedToken = signAuthToken({ userId: uA.id, tenantId: tenantB.id, isSuperAdmin: false });
    const res = await request(app).get('/api/employees').set('Authorization', `Bearer ${spoofedToken}`);
    expect(res.status).toBe(403);
  });
});
