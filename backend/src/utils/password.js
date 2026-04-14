const bcrypt = require('bcrypt');

const COST = 12;
const BCRYPT_MAX_BYTES = 72;

async function hashPassword(plain) {
  if (typeof plain !== 'string' || plain.length === 0) {
    throw new Error('hashPassword: password must be a non-empty string');
  }
  if (Buffer.byteLength(plain, 'utf8') > BCRYPT_MAX_BYTES) {
    throw new Error(`hashPassword: password must not exceed ${BCRYPT_MAX_BYTES} bytes (bcrypt limit)`);
  }
  return bcrypt.hash(plain, COST);
}

async function verifyPassword(plain, hash) {
  if (typeof plain !== 'string' || plain.length === 0) return false;
  if (typeof hash !== 'string' || hash.length === 0) {
    throw new Error('verifyPassword: hash must be a non-empty string');
  }
  return bcrypt.compare(plain, hash);
}

module.exports = { hashPassword, verifyPassword };
