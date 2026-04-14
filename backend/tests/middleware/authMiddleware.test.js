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
    expect(req.auth).toEqual({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
  });

  test('401 when Authorization header is missing', async () => {
    const req = { headers: {} };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatch(/Authorization|missing/i);
  });

  test('401 when Authorization header uses lowercase bearer (scheme is case-sensitive in our impl)', async () => {
    const token = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    const req = { headers: { authorization: `bearer ${token}` } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when Authorization is just "Bearer" with no token', async () => {
    const req = { headers: { authorization: 'Bearer' } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when Authorization is "Bearer " with empty token', async () => {
    const req = { headers: { authorization: 'Bearer ' } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when token is malformed', async () => {
    const req = { headers: { authorization: 'Bearer not.a.jwt' } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatch(/invalid|expired/i);
  });

  test('401 when token is a preAuth type (cannot be used for auth)', async () => {
    const pre = signPreAuthToken({ userId: 'u1' });
    const req = { headers: { authorization: `Bearer ${pre}` } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('401 when token is expired', async () => {
    const jwt = require('jsonwebtoken');
    const expired = jwt.sign(
      { userId: 'u1', tenantId: 't1', isSuperAdmin: false, type: 'auth' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );
    const req = { headers: { authorization: `Bearer ${expired}` } };
    const res = mockRes();
    await authMiddleware(req, res, () => { throw new Error('should not call next'); });
    expect(res.statusCode).toBe(401);
  });

  test('does not leak JWT verification details in error body', async () => {
    const req = { headers: { authorization: 'Bearer garbage.garbage.garbage' } };
    const res = mockRes();
    await authMiddleware(req, res, () => {});
    // Error body should be generic, not "jwt malformed" stacktrace etc.
    expect(res.body.error).not.toMatch(/stack|at Object|jsonwebtoken/i);
  });
});
