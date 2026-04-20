const express = require('express');
const { UniqueConstraintError } = require('sequelize');
const router = express.Router();
const sequelize = require('../database');
const { User, Tenant, TenantMembership } = require('../models');
const { hashPassword } = require('../utils/password');
const { slugifySchemaName } = require('../utils/schemaName');
const { createTenantSchema } = require('../tenantSchema');
const { getDepartmentsForNiche } = require('../constants/nicheDepartments');
const {
  getOperatingHoursForNiche,
  validateOperatingHours,
} = require('../constants/nicheOperatingHours');
const { buildShiftRowsForWeek } = require('../utils/shiftSeeder');

// Hash a password and surface validation errors (empty / over 72 bytes) as 400
// rather than letting hashPassword's throw fall through to a 500.
async function hashOr400(res, password) {
  try {
    return await hashPassword(password);
  } catch (err) {
    res.status(400).json({ error: err.message });
    return null;
  }
}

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
    moduleConfig: t.moduleConfig || null,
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
    operatingHours,       // optional — from onboarding wizard
    departments,          // optional — from onboarding wizard
  } = req.body || {};
  if (!name || typeof name !== 'string' || name.trim() === '') {
    return res.status(400).json({ error: 'name is required' });
  }
  // Validate onboarding overrides before we start the transaction so a bad
  // payload doesn't leave a half-created schema.
  if (operatingHours !== undefined) {
    const check = validateOperatingHours(operatingHours);
    if (!check.ok) return res.status(400).json({ error: `operatingHours: ${check.error}` });
  }
  if (departments !== undefined) {
    if (!Array.isArray(departments)) {
      return res.status(400).json({ error: 'departments must be an array of strings' });
    }
  }
  // If ownerEmail is provided, ownerPassword must be too — and vice versa.
  // Otherwise a client sending only ownerEmail would silently skip owner
  // creation and get a misleading 201 with owner: null.
  if ((ownerEmail && !ownerPassword) || (!ownerEmail && ownerPassword)) {
    return res.status(400).json({ error: 'ownerEmail and ownerPassword must both be provided (or both omitted)' });
  }

  // Slug generation: catch "no alphanumeric characters" as 400 rather than 500.
  let schemaName;
  try {
    schemaName = slugifySchemaName(name);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  // Validate owner password outside the transaction so hashPassword errors
  // surface as 400 without leaving a dangling schema.
  let ownerPasswordHash = null;
  if (ownerEmail && ownerPassword) {
    ownerPasswordHash = await hashOr400(res, ownerPassword);
    if (ownerPasswordHash === null) return; // response already sent
  }

  try {
    // Dedupe: if the slug collides with an existing tenant's schema_name,
    // append a timestamp. Race-safe enough for a super-admin-only endpoint;
    // a true concurrent collision is caught as a unique-constraint error
    // below (→ 409).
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
      if (ownerEmail && ownerPasswordHash) {
        owner = await User.create(
          {
            email: ownerEmail,
            passwordHash: ownerPasswordHash,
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

      // Seed tenant-scoped defaults inside the new schema. Switch the
      // transaction's search_path so TenantSetting.create lands in the new
      // tenant's table (not public).
      await sequelize.query(
        `SET LOCAL search_path TO "${schemaName}", public`,
        { transaction: tx }
      );
      const { TenantSetting } = require('../models');

      // Departments: onboarding override > niche default. Skip seeding if
      // both yield an empty list (e.g., niche 'other' with no override).
      const effectiveDepartments = Array.isArray(departments) && departments.length > 0
        ? departments
            .map((d) => (typeof d === 'string' ? d.trim() : ''))
            .filter((d) => d.length > 0 && d.length <= 80)
        : getDepartmentsForNiche(businessType);
      if (effectiveDepartments.length > 0) {
        await TenantSetting.create({
          tenantId: 1,
          key: 'departments',
          value: JSON.stringify(effectiveDepartments),
          isSensitive: false,
        }, { transaction: tx });
      }

      // Operating hours: onboarding override > niche default. Always seeded —
      // every tenant gets some schedule so the UI has something to render.
      const effectiveHours = operatingHours || getOperatingHoursForNiche(businessType);
      await TenantSetting.create({
        tenantId: 1,
        key: 'operating_hours',
        value: JSON.stringify(effectiveHours),
        isSensitive: false,
      }, { transaction: tx });

      // Seed current-week shifts from those hours so the Shifts calendar
      // isn't empty on the new owner's first login. Full Day shift per
      // open day. Tenant owners can hit "Regenerate from Operating Hours"
      // later to refresh.
      const { Shift } = require('../models');
      const shiftRows = buildShiftRowsForWeek(effectiveHours);
      if (shiftRows.length > 0) {
        await Shift.bulkCreate(shiftRows, { transaction: tx });
      }

      return { tenant, owner };
    });

    res.status(201).json({
      tenant: publicTenant(result.tenant),
      owner: result.owner ? publicUser(result.owner) : null,
    });
  } catch (err) {
    if (err instanceof UniqueConstraintError) {
      // Race: two concurrent POST /tenants with the same name collided on
      // schemaName or email. Caller can retry with a different name.
      return res.status(409).json({ error: 'Tenant or owner already exists — retry with different values' });
    }
    console.error('create tenant error:', err);
    res.status(500).json({ error: 'Failed to create tenant' });
  }
});

// GET a single tenant's full detail, including operating hours and
// departments read from the tenant's schema. Used by the admin edit flow
// to pre-populate the wizard.
router.get('/tenants/:id', async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const { TenantSetting } = require('../models');
    const settings = await sequelize.transaction(async (tx) => {
      // SET LOCAL so the reads land in the tenant's schema.
      await sequelize.query(
        `SET LOCAL search_path TO "${tenant.schemaName}", public`,
        { transaction: tx }
      );
      const rows = await TenantSetting.findAll({
        where: { key: ['operating_hours', 'departments'] },
        transaction: tx,
      });
      const out = {};
      for (const r of rows) {
        try { out[r.key] = JSON.parse(r.value); } catch (_) { out[r.key] = null; }
      }
      return out;
    });

    // Memberships (public-schema association) — who currently has access.
    const memberships = await TenantMembership.findAll({
      where: { tenantId: tenant.id },
      include: [{ association: 'user', attributes: ['id', 'email', 'fullName', 'isSuperAdmin'] }],
    });

    // Fall back to niche defaults if a setting is missing so the edit UI has
    // sensible starting values rather than an empty form.
    const operatingHours = settings.operating_hours || getOperatingHoursForNiche(tenant.businessType);
    const departments = Array.isArray(settings.departments) ? settings.departments
      : getDepartmentsForNiche(tenant.businessType);

    res.json({
      ...publicTenant(tenant),
      operatingHours,
      departments,
      members: memberships.map((m) => ({
        membershipId: m.id,
        user: m.user ? publicUser(m.user) : null,
        createdAt: m.createdAt,
      })),
    });
  } catch (err) {
    console.error('get tenant detail error:', err);
    res.status(500).json({ error: 'Failed to fetch tenant' });
  }
});

// Super admin overwrites a tenant's operating hours and/or departments.
// Mirrors the tenant-scoped /api/settings/{operating-hours,departments}
// endpoints but works for ANY tenant (not just the caller's).
router.put('/tenants/:id/settings', async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const { operatingHours, departments } = req.body || {};
    if (operatingHours !== undefined) {
      const check = validateOperatingHours(operatingHours);
      if (!check.ok) return res.status(400).json({ error: `operatingHours: ${check.error}` });
    }
    let cleanDepartments = null;
    if (departments !== undefined) {
      if (!Array.isArray(departments)) {
        return res.status(400).json({ error: 'departments must be an array of strings' });
      }
      cleanDepartments = departments
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => d.length > 0 && d.length <= 80);
    }

    const { TenantSetting } = require('../models');
    await sequelize.transaction(async (tx) => {
      await sequelize.query(
        `SET LOCAL search_path TO "${tenant.schemaName}", public`,
        { transaction: tx }
      );
      if (operatingHours !== undefined) {
        const [found, created] = await TenantSetting.findOrCreate({
          where: { key: 'operating_hours' },
          defaults: {
            tenantId: 1, key: 'operating_hours',
            value: JSON.stringify(operatingHours), isSensitive: false,
          },
          transaction: tx,
        });
        if (!created) {
          found.value = JSON.stringify(operatingHours);
          await found.save({ transaction: tx });
        }
      }
      if (cleanDepartments !== null) {
        const [found, created] = await TenantSetting.findOrCreate({
          where: { key: 'departments' },
          defaults: {
            tenantId: 1, key: 'departments',
            value: JSON.stringify(cleanDepartments), isSensitive: false,
          },
          transaction: tx,
        });
        if (!created) {
          found.value = JSON.stringify(cleanDepartments);
          await found.save({ transaction: tx });
        }
      }
    });
    res.json({
      operatingHours: operatingHours !== undefined ? operatingHours : undefined,
      departments: cleanDepartments !== null ? cleanDepartments : undefined,
    });
  } catch (err) {
    console.error('update tenant settings error:', err);
    res.status(500).json({ error: 'Failed to update tenant settings' });
  }
});

// Reset a tenant's operating hours to the niche defaults. Parallel to
// reset-departments — explicit so niche changes never silently overwrite
// a tenant's customized schedule.
router.post('/tenants/:id/reset-operating-hours', async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    const defaults = getOperatingHoursForNiche(tenant.businessType);
    const { TenantSetting } = require('../models');
    await sequelize.transaction(async (tx) => {
      await sequelize.query(
        `SET LOCAL search_path TO "${tenant.schemaName}", public`,
        { transaction: tx }
      );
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
        found.value = JSON.stringify(defaults);
        await found.save({ transaction: tx });
      }
    });
    res.json({ operatingHours: defaults });
  } catch (err) {
    console.error('reset operating hours error:', err);
    res.status(500).json({ error: 'Failed to reset operating hours' });
  }
});

// Reset a tenant's departments to the niche defaults. Explicit so we never
// accidentally overwrite a tenant's customized list when they edit their niche.
router.post('/tenants/:id/reset-departments', async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    const defaults = getDepartmentsForNiche(tenant.businessType);
    if (defaults.length === 0) {
      return res.status(400).json({
        error: `No default departments defined for niche "${tenant.businessType || '(none)'}"`,
      });
    }
    const { TenantSetting } = require('../models');
    await sequelize.transaction(async (tx) => {
      await sequelize.query(
        `SET LOCAL search_path TO "${tenant.schemaName}", public`,
        { transaction: tx }
      );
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
      if (!created) {
        found.value = JSON.stringify(defaults);
        await found.save({ transaction: tx });
      }
    });
    res.json({ departments: defaults });
  } catch (err) {
    console.error('reset departments error:', err);
    res.status(500).json({ error: 'Failed to reset departments' });
  }
});

router.put('/tenants/:id', async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    // Whitelist what's editable; immutable fields (id, schemaName, createdAt)
    // must NOT be changeable from the admin UI — schemaName especially is
    // load-bearing for tenantScopeMiddleware.
    const allowed = ['name', 'businessType', 'currency', 'timezone', 'status', 'moduleConfig'];
    const updates = {};
    for (const key of allowed) {
      if (req.body && Object.prototype.hasOwnProperty.call(req.body, key)) {
        updates[key] = req.body[key];
      }
    }
    if (updates.status && !['active', 'suspended'].includes(updates.status)) {
      return res.status(400).json({ error: 'status must be one of: active, suspended' });
    }
    if (updates.name !== undefined && (typeof updates.name !== 'string' || updates.name.trim() === '')) {
      return res.status(400).json({ error: 'name must be a non-empty string' });
    }
    await tenant.update(updates);
    res.json(publicTenant(tenant));
  } catch (err) {
    if (err instanceof UniqueConstraintError) {
      return res.status(409).json({ error: 'A tenant with that name already exists' });
    }
    console.error('update tenant error:', err);
    res.status(500).json({ error: 'Failed to update tenant' });
  }
});

// ---------- Users ----------
router.get('/users', async (_req, res) => {
  try {
    // Whitelist attributes explicitly — never select password_hash.
    // Include memberships so the UI can show current tenant assignments
    // without a second round-trip per user.
    const users = await User.findAll({
      attributes: ['id', 'email', 'fullName', 'isSuperAdmin', 'createdAt'],
      order: [['createdAt', 'DESC']],
      include: [{
        association: 'memberships',
        attributes: ['id', 'tenantId', 'createdAt'],
      }],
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

  // Hash outside the transaction so 72-byte / empty errors surface as 400
  // instead of aborting a transaction that was never really started.
  const passwordHash = await hashOr400(res, password);
  if (passwordHash === null) return;

  try {
    const result = await sequelize.transaction(async (tx) => {
      // Single transaction: user + memberships commit together so a
      // half-created user can't leak if one membership insert fails.
      const user = await User.create(
        {
          email,
          fullName,
          passwordHash,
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
    if (err instanceof UniqueConstraintError) {
      return res.status(409).json({ error: 'A user with that email already exists' });
    }
    console.error('create user error:', err);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.post('/users/:id/password', async (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'password is required' });

  const user = await User.findByPk(req.params.id).catch(() => null);
  if (!user) return res.status(404).json({ error: 'User not found' });

  // Hash outside the try so validation errors surface as 400 not 500.
  const passwordHash = await hashOr400(res, password);
  if (passwordHash === null) return;

  try {
    user.passwordHash = passwordHash;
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
    // Pre-check existence so FK violations surface as 404, not a generic 500.
    // Membership refers to both public.users and public.tenants; if either is
    // missing the foreign key insert would fail with a less helpful error.
    const [user, tenant] = await Promise.all([
      User.findByPk(req.params.id),
      Tenant.findByPk(tenantId),
    ]);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });

    const [membership] = await TenantMembership.findOrCreate({
      where: { userId: req.params.id, tenantId },
      defaults: { userId: req.params.id, tenantId },
    });
    res.status(201).json({
      id: membership.id,
      userId: membership.userId,
      tenantId: membership.tenantId,
      createdAt: membership.createdAt,
    });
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
