const express = require('express');
const router = express.Router();
const { User, TenantMembership, Tenant } = require('../models');
const { verifyPassword } = require('../utils/password');
const { signAuthToken, signPreAuthToken, verifyPreAuthToken, verifyAuthToken } = require('../utils/jwt');

function publicUser(u) {
  return { id: u.id, email: u.email, fullName: u.fullName, isSuperAdmin: u.isSuperAdmin };
}

function publicTenant(t) {
  return { id: t.id, name: t.name, status: t.status, moduleConfig: t.moduleConfig || null };
}

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: 'email and password required' });

    const user = await User.findOne({ where: { email } });
    // NOTE: we return an identical error body + status for "unknown email" and
    // "wrong password" to avoid user enumeration. The timing oracle from skipping
    // bcrypt.compare on unknown email is a documented tradeoff — see Task 15 brief.
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });

    if (user.isSuperAdmin) {
      const tenants = await Tenant.findAll({ where: { status: 'active' } });
      const token = signAuthToken({ userId: user.id, tenantId: null, isSuperAdmin: true });
      return res.json({
        token,
        user: publicUser(user),
        tenants: tenants.map(publicTenant),
      });
    }

    const memberships = await TenantMembership.findAll({ where: { userId: user.id } });
    // NOTE: reaching the 403 branches below reveals that the credentials WERE
    // valid (an attacker doing credential stuffing can distinguish a correct
    // password with no tenant access from a wrong password). For a Super-Admin-
    // provisioned SaaS the blast radius is zero (no tenant access = no API),
    // and we accept this tradeoff for clearer UX ("contact support" beats
    // "invalid credentials" for legitimately-deactivated users). If the threat
    // model changes, flip these to 401 { error: 'Invalid credentials' } and
    // update the three corresponding tests.
    if (memberships.length === 0) {
      return res.status(403).json({ error: 'No tenant membership' });
    }

    // Resolve memberships to active tenants. Suspended tenants are excluded from
    // the user's effective list — a user whose only tenant(s) are suspended is 403.
    // One query per membership (N+1). Acceptable for expected N < 10 in MVP; if
    // consultants-with-many-clients shows up, rewrite as a single findAll({where: {id: [Op.in]: ...}}).
    const activeTenants = [];
    for (const m of memberships) {
      const t = await Tenant.findByPk(m.tenantId);
      if (t && t.status === 'active') activeTenants.push(t);
    }
    if (activeTenants.length === 0) {
      return res.status(403).json({ error: 'No active tenant available' });
    }

    if (activeTenants.length === 1) {
      const tenant = activeTenants[0];
      const token = signAuthToken({ userId: user.id, tenantId: tenant.id, isSuperAdmin: false });
      return res.json({ token, user: publicUser(user), tenant: publicTenant(tenant) });
    }

    const preAuthToken = signPreAuthToken({ userId: user.id });
    return res.json({
      preAuthToken,
      user: publicUser(user),
      tenants: activeTenants.map(publicTenant),
    });
  } catch (err) {
    console.error('login error:', err);
    return res.status(500).json({ error: 'Login failed' });
  }
});

router.post('/select-tenant', async (req, res) => {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      return res.status(401).json({ error: 'Missing or malformed Authorization header' });
    }

    // Accept either auth (super-admin / switch-tenant) or preAuth (from multi-tenant login) tokens.
    // Try auth first; fall back to preAuth. Both paths derive userId ONLY from the token.
    let userId;
    let isSuperAdminFromToken = false;
    try {
      const claims = verifyAuthToken(token);
      userId = claims.userId;
      isSuperAdminFromToken = !!claims.isSuperAdmin;
    } catch (_authErr) {
      try {
        const claims = verifyPreAuthToken(token);
        userId = claims.userId;
      } catch (_preAuthErr) {
        return res.status(401).json({ error: 'Invalid or expired token' });
      }
    }

    const { tenantId } = req.body || {};
    // Special case: super admin sending tenantId: null means "switch to
    // platform mode" — issue a token with no tenant scope. Regular users
    // can't do this (they always need a tenant).
    if (tenantId === null || tenantId === undefined) {
      if (!isSuperAdminFromToken) {
        return res.status(400).json({ error: 'tenantId required' });
      }
      const user = await User.findByPk(userId);
      if (!user || !user.isSuperAdmin) {
        // Second DB-check so a super-admin token stolen after demotion can't
        // re-enter platform mode.
        return res.status(403).json({ error: 'Super admin required for platform mode' });
      }
      const platformToken = signAuthToken({
        userId, tenantId: null, isSuperAdmin: true,
      });
      return res.json({
        token: platformToken,
        user: publicUser(user),
        tenant: null,
      });
    }

    // Check order matters. Non-super-admins must NOT learn whether a tenantId
    // corresponds to a real tenant (or its suspended status) unless they are a
    // member. We collapse both "tenant does not exist" and "user is not a
    // member of it" into an identical 404 response so non-members cannot probe
    // for valid tenant IDs via differential responses.
    //
    // Super admins bypass the membership check; for them, 404 means the tenant
    // truly does not exist (which they are entitled to know).
    //
    // Membership check uses userId from the TOKEN, not the request body — the
    // anti-spoof guarantee. If a future schema adds userId to the body it must
    // NOT be honored here.
    if (!isSuperAdminFromToken) {
      const membership = await TenantMembership.findOne({ where: { userId, tenantId } });
      if (!membership) return res.status(404).json({ error: 'Tenant not found' });
    }

    const tenant = await Tenant.findByPk(tenantId);
    if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
    // Suspended tenants are surfaced AFTER membership — a non-member already
    // got 404 above, so only members / super admins reach this branch and are
    // allowed to know their tenant is suspended.
    if (tenant.status !== 'active') return res.status(403).json({ error: 'Tenant not active' });

    const user = await User.findByPk(userId);
    if (!user) return res.status(401).json({ error: 'User not found' });

    // isSuperAdmin re-read from DB here (not from the incoming token) so a
    // Super Admin demoted mid-session cannot extend super-admin status into
    // the new token. The INCOMING token's `isSuperAdminFromToken` claim is
    // still trusted for bypassing the membership check above within this
    // request — accepted tradeoff for stateless JWTs with a 12h TTL. If a
    // stronger guarantee is needed, add a revocation list.
    const newToken = signAuthToken({
      userId,
      tenantId,
      isSuperAdmin: user.isSuperAdmin,
    });
    return res.json({ token: newToken, user: publicUser(user), tenant: publicTenant(tenant) });
  } catch (err) {
    console.error('select-tenant error:', err);
    return res.status(500).json({ error: 'select-tenant failed' });
  }
});

module.exports = router;
