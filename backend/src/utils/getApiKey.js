const crypto = require('crypto');

const ENCRYPTION_KEY = (process.env.SETTINGS_ENCRYPTION_KEY || 'qualpay-default-encryption-key-32!').slice(0, 32);
const IV_LENGTH = 16;

function decrypt(text) {
  const parts = text.split(':');
  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = Buffer.from(parts[1], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY), iv);
  let decrypted = decipher.update(encrypted);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}

/**
 * Returns the Anthropic API key: first checks DB (TenantSetting), then falls back to env var.
 */
async function getAnthropicApiKey(tenantId = 1, tx) {
  const { TenantSetting } = require('../models');
  const setting = await TenantSetting.findOne({
    where: { tenantId, key: 'anthropic_api_key' },
    transaction: tx,
  });
  if (setting && setting.value) {
    return decrypt(setting.value);
  }
  return process.env.ANTHROPIC_API_KEY || null;
}

/**
 * Returns the Google Drive API key: checks DB (TenantSetting), then falls back to env var.
 */
async function getGoogleApiKey(tenantId = 1, tx) {
  const { TenantSetting } = require('../models');
  const setting = await TenantSetting.findOne({
    where: { tenantId, key: 'google_api_key' },
    transaction: tx,
  });
  if (setting && setting.value) {
    return decrypt(setting.value);
  }
  return process.env.GOOGLE_API_KEY || null;
}

module.exports = { getAnthropicApiKey, getGoogleApiKey, decrypt };
