const sequelize = require('../database');
const { Tenant, TenantMembership } = require('../models');

async function tenantScopeMiddleware(req, res, next) {
  const { userId, tenantId, isSuperAdmin } = req.auth || {};
  if (!userId) return res.status(401).json({ error: 'Not authenticated' });

  let schemaName = null;

  try {
    if (tenantId) {
      const tenant = await Tenant.findByPk(tenantId);
      if (!tenant) return res.status(404).json({ error: 'Tenant not found' });
      if (tenant.status !== 'active') return res.status(403).json({ error: 'Tenant is not active' });

      if (!isSuperAdmin) {
        const membership = await TenantMembership.findOne({ where: { userId, tenantId } });
        if (!membership) return res.status(403).json({ error: 'Not a member of this tenant' });
      }

      schemaName = tenant.schemaName;
    } else if (!isSuperAdmin) {
      return res.status(400).json({ error: 'No active tenant' });
    }
  } catch (err) {
    console.error('tenantScopeMiddleware lookup error:', err);
    return res.status(500).json({ error: 'Failed to resolve tenant' });
  }

  let tx;
  try {
    tx = await sequelize.transaction();
    const setPath = schemaName
      ? `SET LOCAL search_path TO "${schemaName}", public`
      : `SET LOCAL search_path TO public`;
    await sequelize.query(setPath, { transaction: tx });

    req.tx = tx;

    let settled = false;
    const settle = async () => {
      if (settled) return;
      settled = true;
      try {
        if (res.statusCode >= 400) await tx.rollback();
        else await tx.commit();
      } catch (err) {
        console.error('tenantScopeMiddleware commit/rollback error:', err);
      }
    };
    // 'finish' fires on normal response completion.
    // 'close' fires when the client disconnects mid-response — catches the abort
    // case where 'finish' never fires, preventing transaction leaks.
    res.on('finish', settle);
    res.on('close', settle);

    return next();
  } catch (err) {
    if (tx) {
      await tx.rollback().catch((rbErr) => {
        console.error('tenantScopeMiddleware rollback error (after transaction-open failure):', rbErr);
      });
    }
    console.error('tenantScopeMiddleware transaction error:', err);
    return res.status(500).json({ error: 'Failed to scope request to tenant' });
  }
}

module.exports = { tenantScopeMiddleware };
