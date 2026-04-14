const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { TenantSetting } = require('../models');
const { withTx } = require('../utils/withTx');

// Encryption helpers
const ENCRYPTION_KEY = (process.env.SETTINGS_ENCRYPTION_KEY || 'qualpay-default-encryption-key-32!').slice(0, 32);
const IV_LENGTH = 16;

function encrypt(text) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY), iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return iv.toString('hex') + ':' + encrypted.toString('hex');
}

function decrypt(text) {
  const parts = text.split(':');
  const iv = Buffer.from(parts[0], 'hex');
  const encrypted = Buffer.from(parts[1], 'hex');
  const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(ENCRYPTION_KEY), iv);
  let decrypted = decipher.update(encrypted);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  return decrypted.toString();
}

function maskValue(val) {
  if (!val || val.length < 8) return '****';
  return val.slice(0, 7) + '****' + val.slice(-4);
}

// GET / — list all settings for tenant
router.get('/', async (req, res) => {
  try {
    const tenantId = 1; // hardcoded for now
    const settings = await withTx(req, (tx) =>
      TenantSetting.findAll({ where: { tenantId }, transaction: tx })
    );

    const result = settings.map((s) => {
      const plain = s.toJSON();
      if (plain.isSensitive && plain.value) {
        try {
          const decrypted = decrypt(plain.value);
          plain.value = maskValue(decrypted);
        } catch {
          plain.value = '****';
        }
      }
      return plain;
    });

    res.json(result);
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

// GET /:key — get a single setting by key
router.get('/:key', async (req, res) => {
  try {
    const tenantId = 1;
    const setting = await withTx(req, (tx) =>
      TenantSetting.findOne({
        where: { tenantId, key: req.params.key },
        transaction: tx,
      })
    );

    if (!setting) {
      return res.status(404).json({ error: 'Setting not found' });
    }

    const plain = setting.toJSON();
    if (plain.isSensitive && plain.value) {
      try {
        const decrypted = decrypt(plain.value);
        plain.value = maskValue(decrypted);
      } catch {
        plain.value = '****';
      }
    }

    res.json(plain);
  } catch (error) {
    console.error('Error fetching setting:', error);
    res.status(500).json({ error: 'Failed to fetch setting' });
  }
});

// PUT /:key — set a setting value (upsert)
router.put('/:key', async (req, res) => {
  try {
    const tenantId = 1;
    const { value, isSensitive } = req.body;
    const key = req.params.key;

    let storedValue = value;
    const sensitive = isSensitive === true;

    if (sensitive && value) {
      storedValue = encrypt(value);
    }

    const setting = await withTx(req, async (tx) => {
      const [found, created] = await TenantSetting.findOrCreate({
        where: { tenantId, key },
        defaults: { value: storedValue, isSensitive: sensitive },
        transaction: tx,
      });

      if (!created) {
        found.value = storedValue;
        found.isSensitive = sensitive;
        await found.save({ transaction: tx });
      }
      return found;
    });

    // Return masked value for sensitive settings
    const plain = setting.toJSON();
    if (plain.isSensitive && value) {
      plain.value = maskValue(value);
    }

    res.json(plain);
  } catch (error) {
    console.error('Error saving setting:', error);
    res.status(500).json({ error: 'Failed to save setting' });
  }
});

// DELETE /:key — delete a setting
router.delete('/:key', async (req, res) => {
  try {
    const tenantId = 1;
    const deleted = await withTx(req, (tx) =>
      TenantSetting.destroy({
        where: { tenantId, key: req.params.key },
        transaction: tx,
      })
    );

    if (!deleted) {
      return res.status(404).json({ error: 'Setting not found' });
    }

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting setting:', error);
    res.status(500).json({ error: 'Failed to delete setting' });
  }
});

// POST /test-api-key — test the Anthropic API key
router.post('/test-api-key', async (req, res) => {
  try {
    let apiKey = req.body.key;

    // If no key provided, read from stored setting
    if (!apiKey) {
      const setting = await withTx(req, (tx) =>
        TenantSetting.findOne({
          where: { tenantId: 1, key: 'anthropic_api_key' },
          transaction: tx,
        })
      );

      if (setting && setting.value) {
        try {
          apiKey = decrypt(setting.value);
        } catch {
          return res.json({ success: false, error: 'Failed to decrypt stored API key' });
        }
      }
    }

    if (!apiKey) {
      return res.json({ success: false, error: 'No API key provided or stored' });
    }

    const Anthropic = require('@anthropic-ai/sdk');
    const client = new Anthropic({ apiKey });

    const response = await client.messages.create({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 10,
      messages: [{ role: 'user', content: 'Say OK' }],
    });

    // If we get here without error, the key works
    res.json({ success: true });
  } catch (error) {
    console.error('API key test failed:', error.message);
    res.json({ success: false, error: error.message || 'API key validation failed' });
  }
});

module.exports = router;
