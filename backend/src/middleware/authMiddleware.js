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
