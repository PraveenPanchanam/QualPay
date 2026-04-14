const jwt = require('jsonwebtoken');

const AUTH_TTL = '12h';
const PRE_AUTH_TTL = '5m';
const AUTH_TYPE = 'auth';
const PRE_AUTH_TYPE = 'preAuth';

function getSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET env var is required');
  }
  return secret;
}

function signAuthToken({ userId, tenantId, isSuperAdmin }) {
  // Normalize tenantId to null (not undefined) so the claim is always present
  // and unambiguous. Super Admin platform-mode sessions carry tenantId: null.
  const normalizedTenantId = tenantId === undefined ? null : tenantId;
  // Type assertion at the trust boundary: claims flow from here into route scoping,
  // so junk types must not leak through.
  if (normalizedTenantId !== null && typeof normalizedTenantId !== 'string') {
    throw new TypeError(`tenantId must be a string or null, got ${typeof normalizedTenantId}`);
  }
  return jwt.sign(
    {
      userId,
      tenantId: normalizedTenantId,
      isSuperAdmin: !!isSuperAdmin,
      type: AUTH_TYPE,
    },
    getSecret(),
    { expiresIn: AUTH_TTL }
  );
}

function signPreAuthToken({ userId }) {
  return jwt.sign(
    { userId, type: PRE_AUTH_TYPE },
    getSecret(),
    { expiresIn: PRE_AUTH_TTL }
  );
}

function verifyAuthToken(token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('token is required');
  }
  const claims = jwt.verify(token, getSecret());
  if (!claims || claims.type !== AUTH_TYPE) {
    throw new Error('invalid token type: expected auth');
  }
  return claims;
}

function verifyPreAuthToken(token) {
  if (typeof token !== 'string' || token.length === 0) {
    throw new Error('token is required');
  }
  const claims = jwt.verify(token, getSecret());
  if (!claims || claims.type !== PRE_AUTH_TYPE) {
    throw new Error('invalid token type: expected preAuth');
  }
  return claims;
}

module.exports = {
  signAuthToken,
  signPreAuthToken,
  verifyAuthToken,
  verifyPreAuthToken,
};
