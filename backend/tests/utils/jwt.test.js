process.env.JWT_SECRET = 'test-secret-please-ignore';

const jwt = require('jsonwebtoken');
const {
  signAuthToken,
  signPreAuthToken,
  verifyAuthToken,
  verifyPreAuthToken,
} = require('../../src/utils/jwt');

describe('jwt', () => {
  test('signAuthToken round-trips payload through verifyAuthToken', () => {
    const token = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    const claims = verifyAuthToken(token);
    expect(claims.userId).toBe('u1');
    expect(claims.tenantId).toBe('t1');
    expect(claims.isSuperAdmin).toBe(false);
    expect(claims.type).toBe('auth');
  });

  test('signPreAuthToken round-trips payload through verifyPreAuthToken', () => {
    const token = signPreAuthToken({ userId: 'u42' });
    const claims = verifyPreAuthToken(token);
    expect(claims.userId).toBe('u42');
    expect(claims.type).toBe('preAuth');
  });

  test('signAuthToken with undefined tenantId produces token whose tenantId claim is null', () => {
    const token = signAuthToken({ userId: 'super', tenantId: undefined, isSuperAdmin: true });
    const claims = verifyAuthToken(token);
    expect(claims.tenantId).toBeNull();
    // Distinguish null from undefined — must be an explicit null claim, not missing.
    expect(Object.prototype.hasOwnProperty.call(claims, 'tenantId')).toBe(true);
    expect(claims.isSuperAdmin).toBe(true);
  });

  test('verifyAuthToken rejects preAuth tokens', () => {
    const preAuth = signPreAuthToken({ userId: 'u1' });
    expect(() => verifyAuthToken(preAuth)).toThrow(/token type/);
  });

  test('verifyPreAuthToken rejects auth tokens', () => {
    const auth = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
    expect(() => verifyPreAuthToken(auth)).toThrow(/token type/);
  });

  test('verifyAuthToken rejects token with no type claim', () => {
    const noType = jwt.sign({ userId: 'u1' }, process.env.JWT_SECRET);
    expect(() => verifyAuthToken(noType)).toThrow(/token type/);
  });

  test('verifyPreAuthToken rejects token with no type claim', () => {
    const noType = jwt.sign({ userId: 'u1' }, process.env.JWT_SECRET);
    expect(() => verifyPreAuthToken(noType)).toThrow(/token type/);
  });

  test('verifyAuthToken rejects token with unknown type claim', () => {
    const weird = jwt.sign({ userId: 'u1', type: 'refresh' }, process.env.JWT_SECRET);
    expect(() => verifyAuthToken(weird)).toThrow(/token type/);
  });

  test('verifyPreAuthToken rejects token with unknown type claim', () => {
    const weird = jwt.sign({ userId: 'u1', type: 'refresh' }, process.env.JWT_SECRET);
    expect(() => verifyPreAuthToken(weird)).toThrow(/token type/);
  });

  test('signAuthToken throws if tenantId is neither string nor null', () => {
    expect(() => signAuthToken({ userId: 'u1', tenantId: {}, isSuperAdmin: false }))
      .toThrow(/tenantId must be a string or null/);
    expect(() => signAuthToken({ userId: 'u1', tenantId: 42, isSuperAdmin: false }))
      .toThrow(/tenantId must be a string or null/);
    expect(() => signAuthToken({ userId: 'u1', tenantId: [], isSuperAdmin: false }))
      .toThrow(/tenantId must be a string or null/);
  });

  test('verifyAuthToken rejects malformed tokens', () => {
    expect(() => verifyAuthToken('not.a.token')).toThrow(/jwt malformed|invalid token/i);
  });

  test('verifyAuthToken rejects null/undefined/empty token input with stable message', () => {
    expect(() => verifyAuthToken(null)).toThrow('token is required');
    expect(() => verifyAuthToken(undefined)).toThrow('token is required');
    expect(() => verifyAuthToken('')).toThrow('token is required');
  });

  test('verifyPreAuthToken rejects null/undefined/empty token input with stable message', () => {
    expect(() => verifyPreAuthToken(null)).toThrow('token is required');
    expect(() => verifyPreAuthToken(undefined)).toThrow('token is required');
    expect(() => verifyPreAuthToken('')).toThrow('token is required');
  });

  test('verifyAuthToken rejects tokens signed with different secret', () => {
    const bad = jwt.sign({ userId: 'u1', type: 'auth' }, 'other-secret');
    expect(() => verifyAuthToken(bad)).toThrow(/invalid signature/i);
  });

  test('verifyAuthToken rejects expired token', () => {
    const expired = jwt.sign(
      { userId: 'u1', type: 'auth' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );
    expect(() => verifyAuthToken(expired)).toThrow(/expired|jwt expired/i);
  });

  test('verifyPreAuthToken rejects expired token', () => {
    const expired = jwt.sign(
      { userId: 'u1', type: 'preAuth' },
      process.env.JWT_SECRET,
      { expiresIn: '-1s' }
    );
    expect(() => verifyPreAuthToken(expired)).toThrow(/expired|jwt expired/i);
  });

  describe('JWT_SECRET missing', () => {
    let original;
    beforeEach(() => {
      original = process.env.JWT_SECRET;
      delete process.env.JWT_SECRET;
    });
    afterEach(() => {
      process.env.JWT_SECRET = original;
    });

    test('signAuthToken throws when JWT_SECRET is missing', () => {
      expect(() => signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false }))
        .toThrow(/JWT_SECRET/);
    });

    test('signPreAuthToken throws when JWT_SECRET is missing', () => {
      expect(() => signPreAuthToken({ userId: 'u1' })).toThrow(/JWT_SECRET/);
    });

    test('verifyAuthToken throws when JWT_SECRET is missing', () => {
      // Use a token that would otherwise verify — build it with the real secret first.
      process.env.JWT_SECRET = original;
      const token = signAuthToken({ userId: 'u1', tenantId: 't1', isSuperAdmin: false });
      delete process.env.JWT_SECRET;
      expect(() => verifyAuthToken(token)).toThrow(/JWT_SECRET/);
    });

    test('verifyPreAuthToken throws when JWT_SECRET is missing', () => {
      process.env.JWT_SECRET = original;
      const token = signPreAuthToken({ userId: 'u1' });
      delete process.env.JWT_SECRET;
      expect(() => verifyPreAuthToken(token)).toThrow(/JWT_SECRET/);
    });
  });
});
