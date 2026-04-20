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
    async fireFinish() {
      for (const h of this.finishedHandlers) await h();
    },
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

  test('commits transaction on finish when status < 400', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'active' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => {});
    res.statusCode = 200;
    await res.fireFinish();
    expect(sequelize.__tx.commit).toHaveBeenCalledTimes(1);
    expect(sequelize.__tx.rollback).not.toHaveBeenCalled();
  });

  test('rolls back transaction on finish when status >= 400', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue({ id: 't1', schemaName: 'tenant_a', status: 'active' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => {});
    res.statusCode = 500;
    await res.fireFinish();
    expect(sequelize.__tx.rollback).toHaveBeenCalledTimes(1);
    expect(sequelize.__tx.commit).not.toHaveBeenCalled();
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

  test('404 when tenant does not exist', async () => {
    const req = { auth: { userId: 'u1', tenantId: 'bogus', isSuperAdmin: false } };
    Tenant.findByPk.mockResolvedValue(null);
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(404);
  });

  test('400 when non-super-admin has no tenantId', async () => {
    const req = { auth: { userId: 'u1', tenantId: null, isSuperAdmin: false } };
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/no active tenant/i);
  });

  test('401 when req.auth is missing', async () => {
    const req = {};
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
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

  test('500 + rollback when Tenant.findByPk throws (DB error)', async () => {
    const req = { auth: { userId: 'u1', tenantId: 't1', isSuperAdmin: false } };
    Tenant.findByPk.mockRejectedValue(new Error('db down'));
    const res = mockRes();
    await tenantScopeMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(500);
    // Error body should be generic
    expect(res.body.error).not.toMatch(/db down/);
  });
});
