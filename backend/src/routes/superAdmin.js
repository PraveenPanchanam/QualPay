const express = require('express');
const router = express.Router();
const sequelize = require('../database');
const { User, Tenant, TenantMembership } = require('../models');
const { hashPassword } = require('../utils/password');
const { slugifySchemaName } = require('../utils/schemaName');
const { createTenantSchema } = require('../tenantSchema');

// Gate: super admin only. This router is mounted AFTER authMiddleware in
// index.js, so req.auth should be populated. We still guard defensively
// against a missing req.auth (e.g., misconfigured mount order).
router.use((req, res, next) => {
  if (!req.auth || !req.auth.isSuperAdmin) {
    return res.status(403).json({ error: 'Super admin required' });
  }
  next();
});

function publicUser(u) {
  if (!u) return null;
  return {
    id: u.id,
    email: u.email,
    fullName: u.fullName,
    isSuperAdmin: u.isSuperAdmin,
  };
}

function publicTenant(t) {
  if (!t) return null;
  return {
    id: t.id,
    name: t.name,
    schemaName: t.schemaName,
    businessType: t.businessType,
    currency: t.currency,
    timezone: t.timezone,
    status: t.status,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

// ---------- Tenants ----------
router.get('/tenants', async (_req, res) => {
  try {
    const tenants = await Tenant.findAll({ order: [['createdAt', 'DESC']] });
    res.json(tenants.map(publicTenant));
  } catch (err) {
    console.error('list tenants error:', err);
    res.status(500).json({ error: 'Failed to list tenants' });
  }
});

router.post('/tenants', async (req, res) => {
  const {
    name,
    businessType,
    currency,
    timezone,
    ownerEmail,
    ownerPassword,
    ownerFullName,
  } = req.body || {};
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'name is required' });
  }

  try {
    let schemaName = slugifySchemaName(name);
    // Dedupe: if the slug collides with an existing tenant's schema_name,
    // append a timestamp. Cheap collision resolution for the rare case where
    // two tenants share a name; keeps the base slug readable.
    const existing = await Tenant.findAll({ where: { schemaName } });
    if (existing.length > 0) {
      schemaName = `${schemaName}_${Date.now()}`;
    }

    const result = await sequelize.transaction(async (tx) => {
      // Single transaction: if ANY step fails, the schema creation and the
      // registry row roll back together. Prevents a half-created tenant.
      await createTenantSchema(schemaName, { transaction: tx });
      const tenant = await Tenant.create(
        {
          name,
          schemaName,
          businessType: businessType || null,
          currency: currency || 'USD',
          timezone: timezone || 'UTC',
          status: 'active',
        },
        { transaction: tx }
      );

      let owner = null;
      if (ownerEmail && ownerPassword) {
        owner = await User.create(
          {
            email: ownerEmail,
            passwordHash: await hashPassword(ownerPassword),
            fullName: ownerFullName || ownerEmail,
            isSuperAdmin: false,
          },
          { transaction: tx }
        );
        await TenantMembership.create(
          { userId: owner.id, tenantId: tenant.id },
          { transaction: tx }
        );
      }
      return { tenant, owner };
    });

    res.status(201).json({
      tenant: publicTenant(result.tenant),
      owner: result.owner ? publicUser(result.owner) : null,
    });
  } catch (err) {
    console.error('create tenant error:', err);
    res.status(500).json({ error: 'Failed to create tenant' });
  }
});

// ---------- Users ----------
router.get('/users', async (_req, res) => {
  try {
    // Whitelist attributes explicitly — never select password_hash.
    const users = await User.findAll({
      attributes: ['id', 'email', 'fullName', 'isSuperAdmin', 'createdAt'],
      order: [['createdAt', 'DESC']],
    });
    res.json(users);
  } catch (err) {
    console.error('list users error:', err);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

router.post('/users', async (req, res) => {
  const { email, password, fullName, isSuperAdmin, tenantIds } = req.body || {};
  if (!email) return res.status(400).json({ error: 'email is required' });
  if (!password) return res.status(400).json({ error: 'password is required' });
  if (!fullName) return res.status(400).json({ error: 'fullName is required' });

  try {
    const result = await sequelize.transaction(async (tx) => {
      // Single transaction: user + memberships commit together so a
      // half-created user can't leak if one membership insert fails.
      const user = await User.create(
        {
          email,
          fullName,
          passwordHash: await hashPassword(password),
          isSuperAdmin: !!isSuperAdmin,
        },
        { transaction: tx }
      );
      for (const tenantId of tenantIds || []) {
        await TenantMembership.create(
          { userId: user.id, tenantId },
          { transaction: tx }
        );
      }
      return user;
    });
    // Whitelist response — never leak passwordHash.
    res.status(201).json({
      id: result.id,
      email: result.email,
      fullName: result.fullName,
    });
  } catch (err) {
    console.error('create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.post('/users/:id/password', async (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'password is required' });
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.passwordHash = await hashPassword(password);
    await user.save();
    res.json({ ok: true });
  } catch (err) {
    console.error('reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

router.post('/users/:id/memberships', async (req, res) => {
  const { tenantId } = req.body || {};
  if (!tenantId) return res.status(400).json({ error: 'tenantId is required' });
  try {
    const [membership] = await TenantMembership.findOrCreate({
      where: { userId: req.params.id, tenantId },
      defaults: { userId: req.params.id, tenantId },
    });
    res.status(201).json(membership);
  } catch (err) {
    console.error('add membership error:', err);
    res.status(500).json({ error: 'Failed to add membership' });
  }
});

router.delete('/users/:id/memberships/:tenantId', async (req, res) => {
  try {
    await TenantMembership.destroy({
      where: { userId: req.params.id, tenantId: req.params.tenantId },
    });
    res.status(204).end();
  } catch (err) {
    console.error('delete membership error:', err);
    res.status(500).json({ error: 'Failed to remove membership' });
  }
});

module.exports = router;
