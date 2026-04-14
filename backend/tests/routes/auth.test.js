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
  test('returns 401 for unknown email with generic error (no user enumeration)', async () => {
    User.findOne.mockResolvedValue(null);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'x' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
    // Must not hint at whether email was unknown vs password was wrong
    expect(res.body.error).not.toMatch(/email|user|not found|unknown/i);
  });

  test('returns 401 for wrong password with the same generic error', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', passwordHash: 'h', isSuperAdmin: false, email: 'u@e.com', fullName: 'U' });
    verifyPassword.mockResolvedValue(false);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'user@example.com', password: 'x' });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid credentials/i);
    expect(res.body.error).not.toMatch(/password|wrong|incorrect/i);
  });

  test('returns 400 when email or password missing', async () => {
    const r1 = await request(buildApp()).post('/api/auth/login').send({ email: 'x@e.com' });
    expect(r1.status).toBe(400);
    const r2 = await request(buildApp()).post('/api/auth/login').send({ password: 'x' });
    expect(r2.status).toBe(400);
    const r3 = await request(buildApp()).post('/api/auth/login').send({});
    expect(r3.status).toBe(400);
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
    expect(res.body.user).toEqual(expect.objectContaining({ id: 'u1', email: 'u@e.com', isSuperAdmin: false }));
    // Must NOT leak the password hash
    expect(res.body.user.passwordHash).toBeUndefined();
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
    // preAuthToken path must NOT return a real auth token
    expect(res.body.token).toBeUndefined();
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

// ===== Quality-bar extensions =====

describe('POST /api/auth/login — edge cases', () => {
  test('403 when non-super-admin user has no tenant memberships', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([]);
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/membership|no tenant/i);
  });

  test('403 when single-tenant user\'s only tenant is suspended', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }]);
    Tenant.findByPk.mockResolvedValue({ id: 't1', name: 'Acme', status: 'suspended' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(res.status).toBe(403);
  });

  test('403 when multi-tenant user has memberships but ALL tenants are suspended', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }, { tenantId: 't2' }]);
    Tenant.findByPk
      .mockResolvedValueOnce({ id: 't1', name: 'A', status: 'suspended' })
      .mockResolvedValueOnce({ id: 't2', name: 'B', status: 'suspended' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(res.status).toBe(403);
  });

  test('multi-tenant user with one active and one suspended sees only the active in the list', async () => {
    User.findOne.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'h', isSuperAdmin: false });
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }, { tenantId: 't2' }]);
    Tenant.findByPk
      .mockResolvedValueOnce({ id: 't1', name: 'A', status: 'active' })
      .mockResolvedValueOnce({ id: 't2', name: 'B', status: 'suspended' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    // One active membership = treat as single-tenant user (issue real token, not preAuth)
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.tenant).toEqual(expect.objectContaining({ id: 't1', status: 'active' }));
  });

  test('response body never contains passwordHash for any branch', async () => {
    const userRow = { id: 'u1', email: 'u@e.com', fullName: 'U', passwordHash: 'SECRET_HASH', isSuperAdmin: false };
    User.findOne.mockResolvedValue(userRow);
    verifyPassword.mockResolvedValue(true);
    TenantMembership.findAll.mockResolvedValue([{ tenantId: 't1' }]);
    Tenant.findByPk.mockResolvedValue({ id: 't1', name: 'A', status: 'active' });
    const res = await request(buildApp()).post('/api/auth/login')
      .send({ email: 'u@e.com', password: 'x' });
    expect(JSON.stringify(res.body)).not.toContain('SECRET_HASH');
  });
});

describe('POST /api/auth/select-tenant', () => {
  const { signAuthToken, signPreAuthToken } = require('../../src/utils/jwt');

  test('400 when tenantId is missing', async () => {
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/tenantId/i);
  });

  test('401 when Authorization header is missing', async () => {
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .send({ tenantId: 't1' });
    expect(res.status).toBe(401);
  });

  test('401 when token is malformed', async () => {
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', 'Bearer not.a.token')
      .send({ tenantId: 't1' });
    expect(res.status).toBe(401);
  });

  test('404 (non-member) when tenant does not exist', async () => {
    // Non-members never reach the Tenant.findByPk call — membership check
    // returns null first, producing 404. Collapsing "nonexistent" and
    // "not-a-member" into the same 404 prevents tenant-ID enumeration.
    TenantMembership.findOne.mockResolvedValue(null);
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: 'missing' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/tenant not found/i);
  });

  test('404 when super admin requests a nonexistent tenant', async () => {
    Tenant.findByPk.mockResolvedValue(null);
    User.findByPk.mockResolvedValue({ id: 'u1', email: 'sa@e.com', fullName: 'SA', isSuperAdmin: true });
    const authToken = signAuthToken({ userId: 'u1', tenantId: null, isSuperAdmin: true });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tenantId: 'missing' });
    expect(res.status).toBe(404);
  });

  test('403 when member of a suspended tenant', async () => {
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    Tenant.findByPk.mockResolvedValue({ id: 't1', name: 'A', status: 'suspended' });
    User.findByPk.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', isSuperAdmin: false });
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: 't1' });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/not active/i);
  });

  test('404 (non-member) when tenant exists and is suspended — must not leak suspended status', async () => {
    // Non-member gets 404 even though the tenant is real + suspended. This is
    // the info-leak fix: suspended tenant IDs must not be probeable.
    TenantMembership.findOne.mockResolvedValue(null);
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: 't1' });
    expect(res.status).toBe(404);
    // Must NOT reveal "suspended"
    expect(res.body.error).not.toMatch(/suspend|active|member/i);
    // Must NOT have called Tenant.findByPk (membership check short-circuits)
    expect(Tenant.findByPk).not.toHaveBeenCalled();
  });

  test('404 (non-member) when user is not a member of an existing active tenant', async () => {
    TenantMembership.findOne.mockResolvedValue(null);
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: 't2' });
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/tenant not found/i);
  });

  test('issues new auth token on successful preAuth -> tenant selection', async () => {
    Tenant.findByPk.mockResolvedValue({ id: 't1', name: 'A', status: 'active' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm1' });
    User.findByPk.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', isSuperAdmin: false });
    const token = signPreAuthToken({ userId: 'u1' });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${token}`)
      .send({ tenantId: 't1' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.tenant).toEqual(expect.objectContaining({ id: 't1', name: 'A' }));
  });

  test('existing auth token can switch tenants (membership check runs for non-super-admin)', async () => {
    Tenant.findByPk.mockResolvedValue({ id: 't2', name: 'B', status: 'active' });
    TenantMembership.findOne.mockResolvedValue({ id: 'm2' });
    User.findByPk.mockResolvedValue({ id: 'u1', email: 'u@e.com', fullName: 'U', isSuperAdmin: false });
    const authToken = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tenantId: 't2' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    // Membership check MUST have run
    expect(TenantMembership.findOne).toHaveBeenCalledWith({ where: { userId: 'u1', tenantId: 't2' } });
  });

  test('super admin can switch to any tenant without membership check', async () => {
    Tenant.findByPk.mockResolvedValue({ id: 't9', name: 'Any', status: 'active' });
    User.findByPk.mockResolvedValue({ id: 'u1', email: 'sa@e.com', fullName: 'SA', isSuperAdmin: true });
    const authToken = signAuthToken({ userId: 'u1', tenantId: null, isSuperAdmin: true });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tenantId: 't9' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(TenantMembership.findOne).not.toHaveBeenCalled();
  });

  test('mismatched-user attack: auth token for userA, membership lookup must use userA (not trust body)', async () => {
    // Attacker sends a valid userA auth token + spoofed userId:'userB' in body
    // trying to authorize via userB's membership. Server must use userA from
    // token; result is 404 (userA is not a member of t1).
    TenantMembership.findOne.mockResolvedValue(null);
    const authToken = signAuthToken({ userId: 'userA', tenantId: 't0', isSuperAdmin: false });
    const res = await request(buildApp())
      .post('/api/auth/select-tenant')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ tenantId: 't1', userId: 'userB' /* attacker tries to spoof */ });
    expect(res.status).toBe(404);
    // Verify the lookup used userA from the token, not userB from the body
    expect(TenantMembership.findOne).toHaveBeenCalledWith({ where: { userId: 'userA', tenantId: 't1' } });
  });
});
