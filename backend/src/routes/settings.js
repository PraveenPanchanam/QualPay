const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { TenantSetting, Tenant } = require('../models');
const { withTx } = require('../utils/withTx');
const { getDepartmentsForNiche } = require('../constants/nicheDepartments');
const {
  getOperatingHoursForNiche,
  validateOperatingHours,
} = require('../constants/nicheOperatingHours');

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

// GET /departments — return the active tenant's department list.
//
// Auto-seeds from the tenant's niche defaults on first read if the setting
// doesn't exist yet. This handles tenants provisioned before the niche-aware
// seeding existed (like ShopKiraana from the initial migration).
router.get('/departments', async (req, res) => {
  try {
    const list = await withTx(req, async (tx) => {
      const setting = await TenantSetting.findOne({
        where: { key: 'departments' },
        transaction: tx,
      });
      if (setting && setting.value) {
        try {
          const parsed = JSON.parse(setting.value);
          if (Array.isArray(parsed)) return parsed;
        } catch (_) {
          // Corrupted value — fall through to re-seed
        }
      }
      // No setting or corrupted: auto-seed from the tenant's niche.
      // req.auth.tenantId is the public.tenants UUID; look up the niche there
      // via the Tenant registry (which lives in public, not the tenant schema).
      const tenantRow = await Tenant.findByPk(req.auth.tenantId);
      const defaults = getDepartmentsForNiche(tenantRow ? tenantRow.businessType : null);
      if (defaults.length === 0) {
        return []; // No preset for this niche; owner adds custom entries
      }
      const [found, created] = await TenantSetting.findOrCreate({
        where: { key: 'departments' },
        defaults: {
          tenantId: 1,
          key: 'departments',
          value: JSON.stringify(defaults),
          isSensitive: false,
        },
        transaction: tx,
      });
      if (!created && found.value !== JSON.stringify(defaults)) {
        found.value = JSON.stringify(defaults);
        await found.save({ transaction: tx });
      }
      return defaults;
    });
    res.json({ departments: list });
  } catch (error) {
    console.error('Error fetching departments setting:', error);
    res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

// PUT /departments — replace the active tenant's department list
// (owners / managers managing their own tenant)
router.put('/departments', async (req, res) => {
  try {
    const { departments } = req.body || {};
    if (!Array.isArray(departments)) {
      return res.status(400).json({ error: 'departments must be an array of strings' });
    }
    // Normalize: trim, drop empties, cap length
    const clean = departments
      .map((d) => (typeof d === 'string' ? d.trim() : ''))
      .filter((d) => d.length > 0 && d.length <= 80);
    if (clean.length === 0) {
      return res.status(400).json({ error: 'departments must contain at least one non-empty string' });
    }

    await withTx(req, async (tx) => {
      const [found, created] = await TenantSetting.findOrCreate({
        where: { key: 'departments' },
        defaults: {
          tenantId: 1,
          key: 'departments',
          value: JSON.stringify(clean),
          isSensitive: false,
        },
        transaction: tx,
      });
      if (!created) {
        found.value = JSON.stringify(clean);
        await found.save({ transaction: tx });
      }
    });
    res.json({ departments: clean });
  } catch (error) {
    console.error('Error saving departments:', error);
    res.status(500).json({ error: 'Failed to save departments' });
  }
});

// GET /operating-hours — tenant's operating hours, auto-seed from niche on
// first read. Same pattern as /departments.
router.get('/operating-hours', async (req, res) => {
  try {
    const hours = await withTx(req, async (tx) => {
      const setting = await TenantSetting.findOne({
        where: { key: 'operating_hours' },
        transaction: tx,
      });
      if (setting && setting.value) {
        try {
          const parsed = JSON.parse(setting.value);
          if (parsed && typeof parsed === 'object') return parsed;
        } catch (_) {
          // Corrupted — fall through to reseed
        }
      }
      const tenantRow = await Tenant.findByPk(req.auth.tenantId);
      const defaults = getOperatingHoursForNiche(tenantRow ? tenantRow.businessType : null);
      const [found, created] = await TenantSetting.findOrCreate({
        where: { key: 'operating_hours' },
        defaults: {
          tenantId: 1,
          key: 'operating_hours',
          value: JSON.stringify(defaults),
          isSensitive: false,
        },
        transaction: tx,
      });
      if (!created) {
        // Corrupted existing value — overwrite with defaults.
        found.value = JSON.stringify(defaults);
        await found.save({ transaction: tx });
      }
      return defaults;
    });
    res.json({ operatingHours: hours });
  } catch (error) {
    console.error('Error fetching operating hours:', error);
    res.status(500).json({ error: 'Failed to fetch operating hours' });
  }
});

router.put('/operating-hours', async (req, res) => {
  try {
    const { operatingHours } = req.body || {};
    const check = validateOperatingHours(operatingHours);
    if (!check.ok) return res.status(400).json({ error: check.error });

    await withTx(req, async (tx) => {
      const [found, created] = await TenantSetting.findOrCreate({
        where: { key: 'operating_hours' },
        defaults: {
          tenantId: 1,
          key: 'operating_hours',
          value: JSON.stringify(operatingHours),
          isSensitive: false,
        },
        transaction: tx,
      });
      if (!created) {
        found.value = JSON.stringify(operatingHours);
        await found.save({ transaction: tx });
      }
    });
    res.json({ operatingHours });
  } catch (error) {
    console.error('Error saving operating hours:', error);
    res.status(500).json({ error: 'Failed to save operating hours' });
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
