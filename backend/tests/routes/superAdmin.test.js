process.env.JWT_SECRET = 'test-secret-please-ignore';

jest.mock('../../src/models', () => ({
  User: { findAll: jest.fn(), findByPk: jest.fn(), create: jest.fn(), update: jest.fn() },
  Tenant: { findAll: jest.fn(), findByPk: jest.fn(), create: jest.fn() },
  TenantMembership: { create: jest.fn(), destroy: jest.fn(), findOrCreate: jest.fn() },
}));
jest.mock('../../src/utils/password', () => ({ hashPassword: jest.fn().mockResolvedValue('HASHED') }));
jest.mock('../../src/tenantSchema', () => ({
  createTenantSchema: jest.fn().mockResolvedValue(),
}));
// Stub sequelize.transaction to just invoke the callback with a fake tx
jest.mock('../../src/database', () => ({
  transaction: (fn) => fn({ id: 'fake-tx' }),
}));

const request = require('supertest');
const express = require('express');
const { User, Tenant, TenantMembership } = require('../../src/models');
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

describe('super admin gate (every endpoint)', () => {
  test('403 for non-super-admin on GET /tenants', async () => {
    const res = await request(buildApp(false)).get('/api/admin/tenants');
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on POST /tenants', async () => {
    const res = await request(buildApp(false)).post('/api/admin/tenants').send({ name: 'X' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on GET /users', async () => {
    const res = await request(buildApp(false)).get('/api/admin/users');
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on POST /users', async () => {
    const res = await request(buildApp(false)).post('/api/admin/users').send({ email: 'x@e.com', password: 'p', fullName: 'X' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on POST /users/:id/password', async () => {
    const res = await request(buildApp(false)).post('/api/admin/users/u1/password').send({ password: 'new' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on POST /users/:id/memberships', async () => {
    const res = await request(buildApp(false)).post('/api/admin/users/u1/memberships').send({ tenantId: 't1' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 for non-super-admin on DELETE /users/:id/memberships/:tenantId', async () => {
    const res = await request(buildApp(false)).delete('/api/admin/users/u1/memberships/t1');
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/super admin/i);
  });

  test('403 when req.auth is undefined (defense-in-depth)', async () => {
    const app = express();
    app.use(express.json());
    // No req.auth populated at all — gate must still refuse.
    app.use('/api/admin', superAdminRouter);
    const res = await request(app).get('/api/admin/tenants');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/admin/tenants', () => {
  test('returns tenant list ordered by createdAt DESC', async () => {
    Tenant.findAll.mockResolvedValue([
      { id: 't1', name: 'Acme', schemaName: 'tenant_acme', status: 'active', createdAt: new Date('2026-04-10') },
      { id: 't2', name: 'Beta', schemaName: 'tenant_beta', status: 'active', createdAt: new Date('2026-04-12') },
    ]);
    const res = await request(buildApp(true)).get('/api/admin/tenants');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(Tenant.findAll).toHaveBeenCalledWith(expect.objectContaining({ order: [['createdAt', 'DESC']] }));
  });
});

describe('POST /api/admin/tenants', () => {
  test('400 when name is missing', async () => {
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ businessType: 'x' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/name/i);
  });

  test('400 when name is empty string', async () => {
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ name: '' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/name/i);
  });

  test('creates tenant schema and registry row without owner', async () => {
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockResolvedValue({ id: 't2', name: 'Bobs Cafe', schemaName: 'tenant_bobs_cafe' });
    const res = await request(buildApp(true)).post('/api/admin/tenants')
      .send({ name: 'Bobs Cafe', businessType: 'cafe', currency: 'USD', timezone: 'UTC' });
    expect(res.status).toBe(201);
    expect(createTenantSchema).toHaveBeenCalledWith('tenant_bobs_cafe', expect.any(Object));
    expect(Tenant.create).toHaveBeenCalled();
    expect(User.create).not.toHaveBeenCalled();
  });

  test('creates tenant + owner + membership in one transaction when owner creds provided', async () => {
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockResolvedValue({ id: 't3', name: 'DeliCo', schemaName: 'tenant_delico' });
    User.create.mockResolvedValue({ id: 'u9', email: 'owner@delico.com', fullName: 'Deli Owner' });
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({
      name: 'DeliCo',
      ownerEmail: 'owner@delico.com',
      ownerPassword: 'SafePass123!',
      ownerFullName: 'Deli Owner',
    });
    expect(res.status).toBe(201);
    expect(User.create).toHaveBeenCalled();
    expect(TenantMembership.create).toHaveBeenCalled();
    // Owner payload must be in response
    expect(res.body.owner).toEqual(expect.objectContaining({
      id: 'u9', email: 'owner@delico.com', fullName: 'Deli Owner',
    }));
  });

  test('disambiguates schema name collision by appending timestamp', async () => {
    Tenant.findAll.mockResolvedValue([{ id: 'existing', schemaName: 'tenant_acme' }]);
    Tenant.create.mockResolvedValue({ id: 't99', name: 'Acme', schemaName: 'tenant_acme_1700000000000' });
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ name: 'Acme' });
    expect(res.status).toBe(201);
    // createTenantSchema was called with a deduplicated name starting with tenant_acme_
    const [calledSchemaName] = createTenantSchema.mock.calls[0];
    expect(calledSchemaName).toMatch(/^tenant_acme_\d+$/);
  });

  test('response never contains passwordHash', async () => {
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockResolvedValue({ id: 't4', name: 'X', schemaName: 'tenant_x' });
    User.create.mockResolvedValue({ id: 'u4', email: 'x@e.com', fullName: 'X', passwordHash: 'SHOULD_NEVER_LEAK' });
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({
      name: 'X', ownerEmail: 'x@e.com', ownerPassword: 'p', ownerFullName: 'X',
    });
    expect(JSON.stringify(res.body)).not.toContain('SHOULD_NEVER_LEAK');
  });

  test('owner is null in response when no owner creds provided', async () => {
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockResolvedValue({ id: 't5', name: 'Y', schemaName: 'tenant_y' });
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ name: 'Y' });
    expect(res.status).toBe(201);
    expect(res.body.owner).toBeNull();
  });
});

describe('GET /api/admin/users', () => {
  test('returns users without passwordHash', async () => {
    User.findAll.mockResolvedValue([
      { id: 'u1', email: 'a@e.com', fullName: 'A', isSuperAdmin: true, createdAt: new Date() },
    ]);
    const res = await request(buildApp(true)).get('/api/admin/users');
    expect(res.status).toBe(200);
    // Assert the findAll attributes whitelist the fields — no password_hash
    expect(User.findAll).toHaveBeenCalledWith(expect.objectContaining({
      attributes: expect.arrayContaining(['id', 'email', 'fullName', 'isSuperAdmin', 'createdAt']),
    }));
    // And never contains hash in the body
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });
});

describe('POST /api/admin/users', () => {
  test('400 when email missing', async () => {
    const r = await request(buildApp(true)).post('/api/admin/users').send({ password: 'p', fullName: 'X' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/email/i);
  });

  test('400 when password missing', async () => {
    const r = await request(buildApp(true)).post('/api/admin/users').send({ email: 'x@e.com', fullName: 'X' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/password/i);
  });

  test('400 when fullName missing', async () => {
    const r = await request(buildApp(true)).post('/api/admin/users').send({ email: 'x@e.com', password: 'p' });
    expect(r.status).toBe(400);
    expect(r.body.error).toMatch(/fullName/i);
  });

  test('creates user with hashed password and memberships', async () => {
    User.create.mockResolvedValue({ id: 'u10', email: 'new@e.com', fullName: 'New' });
    const res = await request(buildApp(true)).post('/api/admin/users').send({
      email: 'new@e.com', password: 'SafePass!', fullName: 'New', tenantIds: ['t1', 't2'],
    });
    expect(res.status).toBe(201);
    expect(User.create).toHaveBeenCalledWith(expect.objectContaining({
      email: 'new@e.com', passwordHash: 'HASHED', fullName: 'New',
    }), expect.any(Object));
    expect(TenantMembership.create).toHaveBeenCalledTimes(2);
    // Response must NOT contain passwordHash
    expect(res.body.passwordHash).toBeUndefined();
  });

  test('creates super admin user when isSuperAdmin=true', async () => {
    User.create.mockResolvedValue({ id: 'u11', email: 'sa@e.com', fullName: 'SA' });
    await request(buildApp(true)).post('/api/admin/users').send({
      email: 'sa@e.com', password: 'p', fullName: 'SA', isSuperAdmin: true,
    });
    expect(User.create).toHaveBeenCalledWith(
      expect.objectContaining({ isSuperAdmin: true }),
      expect.any(Object)
    );
  });

  test('response never leaks passwordHash even if model returns one', async () => {
    User.create.mockResolvedValue({ id: 'u12', email: 'x@e.com', fullName: 'X', passwordHash: 'LEAK_HASH' });
    const res = await request(buildApp(true)).post('/api/admin/users').send({
      email: 'x@e.com', password: 'p', fullName: 'X',
    });
    expect(res.status).toBe(201);
    expect(JSON.stringify(res.body)).not.toContain('LEAK_HASH');
  });
});

describe('POST /api/admin/users/:id/password', () => {
  test('400 when password missing', async () => {
    const res = await request(buildApp(true)).post('/api/admin/users/u1/password').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/password/i);
  });

  test('404 when user not found', async () => {
    User.findByPk.mockResolvedValue(null);
    const res = await request(buildApp(true)).post('/api/admin/users/bogus/password').send({ password: 'new' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });

  test('hashes new password and saves', async () => {
    const saveMock = jest.fn().mockResolvedValue();
    User.findByPk.mockResolvedValue({ id: 'u1', passwordHash: 'old', save: saveMock });
    const res = await request(buildApp(true)).post('/api/admin/users/u1/password').send({ password: 'new-pass' });
    expect(res.status).toBe(200);
    expect(saveMock).toHaveBeenCalled();
  });

  test('response does not include passwordHash', async () => {
    const saveMock = jest.fn().mockResolvedValue();
    User.findByPk.mockResolvedValue({ id: 'u1', passwordHash: 'old', save: saveMock });
    const res = await request(buildApp(true)).post('/api/admin/users/u1/password').send({ password: 'new-pass' });
    expect(JSON.stringify(res.body)).not.toMatch(/hash/i);
  });
});

describe('POST /api/admin/users/:id/memberships', () => {
  test('400 when tenantId missing', async () => {
    const res = await request(buildApp(true)).post('/api/admin/users/u1/memberships').send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/tenantId/i);
  });

  test('404 when user does not exist', async () => {
    User.findByPk.mockResolvedValue(null);
    Tenant.findByPk.mockResolvedValue({ id: 't1' });
    const res = await request(buildApp(true)).post('/api/admin/users/bogus/memberships').send({ tenantId: 't1' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/user not found/i);
    expect(TenantMembership.findOrCreate).not.toHaveBeenCalled();
  });

  test('404 when tenant does not exist', async () => {
    User.findByPk.mockResolvedValue({ id: 'u1' });
    Tenant.findByPk.mockResolvedValue(null);
    const res = await request(buildApp(true)).post('/api/admin/users/u1/memberships').send({ tenantId: 'bogus' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/tenant not found/i);
    expect(TenantMembership.findOrCreate).not.toHaveBeenCalled();
  });

  test('201 returns whitelisted membership fields (findOrCreate)', async () => {
    User.findByPk.mockResolvedValue({ id: 'u1' });
    Tenant.findByPk.mockResolvedValue({ id: 't1' });
    TenantMembership.findOrCreate.mockResolvedValue([
      { id: 'm1', userId: 'u1', tenantId: 't1', createdAt: new Date('2026-04-13') },
      true,
    ]);
    const res = await request(buildApp(true)).post('/api/admin/users/u1/memberships').send({ tenantId: 't1' });
    expect(res.status).toBe(201);
    expect(res.body).toEqual(expect.objectContaining({ id: 'm1', userId: 'u1', tenantId: 't1' }));
  });

  test('idempotent: returns 201 even when membership already existed', async () => {
    User.findByPk.mockResolvedValue({ id: 'u1' });
    Tenant.findByPk.mockResolvedValue({ id: 't1' });
    TenantMembership.findOrCreate.mockResolvedValue([
      { id: 'm1', userId: 'u1', tenantId: 't1', createdAt: new Date() },
      false,
    ]);
    const res = await request(buildApp(true)).post('/api/admin/users/u1/memberships').send({ tenantId: 't1' });
    expect(res.status).toBe(201);
  });
});

describe('DELETE /api/admin/users/:id/memberships/:tenantId', () => {
  test('returns 204 on successful delete', async () => {
    TenantMembership.destroy.mockResolvedValue(1);
    const res = await request(buildApp(true)).delete('/api/admin/users/u1/memberships/t1');
    expect(res.status).toBe(204);
    expect(TenantMembership.destroy).toHaveBeenCalledWith({ where: { userId: 'u1', tenantId: 't1' } });
  });

  test('returns 204 even when no rows matched (idempotent)', async () => {
    TenantMembership.destroy.mockResolvedValue(0);
    const res = await request(buildApp(true)).delete('/api/admin/users/u1/memberships/t1');
    expect(res.status).toBe(204);
  });
});

// ===== Quality-bar additions from code review =====

describe('POST /api/admin/tenants — owner credential validation', () => {
  test('400 when ownerEmail given without ownerPassword', async () => {
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({
      name: 'Acme', ownerEmail: 'a@e.com',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/ownerEmail and ownerPassword/i);
    expect(createTenantSchema).not.toHaveBeenCalled();
  });

  test('400 when ownerPassword given without ownerEmail', async () => {
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({
      name: 'Acme', ownerPassword: 'pass',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/ownerEmail and ownerPassword/i);
  });

  test('400 when ownerPassword is empty string (caught by paired-credential check)', async () => {
    // Empty string is falsy, so the `(ownerEmail && !ownerPassword)` check
    // fires before hashPassword is ever called. No mock rejection needed;
    // queuing one here would leak into later tests via mockRejectedValueOnce.
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({
      name: 'Acme', ownerEmail: 'a@e.com', ownerPassword: '',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/ownerEmail and ownerPassword/i);
  });

  test('400 when name has no alphanumerics (slugifySchemaName throws)', async () => {
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ name: '!!!' });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/alphanumeric|unsafe|name/i);
    expect(createTenantSchema).not.toHaveBeenCalled();
  });

  test('409 when concurrent create collides on unique constraint', async () => {
    const { UniqueConstraintError } = require('sequelize');
    Tenant.findAll.mockResolvedValue([]);
    Tenant.create.mockRejectedValue(new UniqueConstraintError({ errors: [] }));
    const res = await request(buildApp(true)).post('/api/admin/tenants').send({ name: 'Acme' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists|retry/i);
  });
});

describe('POST /api/admin/users — password and duplicate validation', () => {
  test('400 when password exceeds 72 bytes (hashPassword throws)', async () => {
    const { hashPassword } = require('../../src/utils/password');
    hashPassword.mockRejectedValueOnce(new Error('hashPassword: password must not exceed 72 bytes (bcrypt limit)'));
    const res = await request(buildApp(true)).post('/api/admin/users').send({
      email: 'x@e.com', password: 'a'.repeat(73), fullName: 'X',
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/72 bytes/i);
    expect(User.create).not.toHaveBeenCalled();
  });

  test('409 when email already exists', async () => {
    const { UniqueConstraintError } = require('sequelize');
    User.create.mockRejectedValue(new UniqueConstraintError({ errors: [] }));
    const res = await request(buildApp(true)).post('/api/admin/users').send({
      email: 'dup@e.com', password: 'p', fullName: 'Dup',
    });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/already exists/i);
  });
});

describe('POST /api/admin/users/:id/password — 400 on hashPassword error', () => {
  test('400 when password exceeds 72 bytes', async () => {
    const { hashPassword } = require('../../src/utils/password');
    User.findByPk.mockResolvedValue({ id: 'u1', passwordHash: 'old', save: jest.fn() });
    hashPassword.mockRejectedValueOnce(new Error('hashPassword: password must not exceed 72 bytes (bcrypt limit)'));
    const res = await request(buildApp(true))
      .post('/api/admin/users/u1/password')
      .send({ password: 'a'.repeat(73) });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/72 bytes/i);
  });
});
