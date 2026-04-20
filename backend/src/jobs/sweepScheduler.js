const DEFAULT_INTERVAL = 60 * 60 * 1000; // 1 hour in ms

const INTERVAL_MAP = {
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

let sweepTimer = null;

// Helper: open a Sequelize transaction and SET LOCAL search_path to the tenant's
// schema, run the callback with the transaction, commit/rollback. This mirrors
// what tenantScopeMiddleware does for request-scoped work.
async function runInTenantTx(tenant, fn) {
  const sequelize = require('../database');
  const { assertSafeSchemaName } = require('../tenantSchema');
  assertSafeSchemaName(tenant.schemaName);
  const tx = await sequelize.transaction();
  try {
    await sequelize.query(
      `SET LOCAL search_path TO "${tenant.schemaName}", public`,
      { transaction: tx }
    );
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback().catch(() => {});
    throw err;
  }
}

async function startSweepScheduler() {
  // Clear any existing timer
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }

  // Read the global scheduler interval from ShopKiraana's settings for now.
  // Future: per-tenant schedules would require multiple timers or an interval
  // that's the GCD/min of all tenants; this version keeps a single interval
  // and iterates active tenants on each tick.
  let interval = DEFAULT_INTERVAL;
  try {
    const { Tenant, TenantSetting } = require('../models');
    const firstTenant = await Tenant.findOne({ where: { status: 'active' }, order: [['createdAt', 'ASC']] });
    if (firstTenant) {
      await runInTenantTx(firstTenant, async (tx) => {
        const intervalSetting = await TenantSetting.findOne({
          where: { key: 'gdrive_sweep_interval' },
          transaction: tx,
        });
        if (intervalSetting && intervalSetting.value && INTERVAL_MAP[intervalSetting.value]) {
          interval = INTERVAL_MAP[intervalSetting.value];
        }
      });
    }
  } catch (err) {
    console.log('[Auto-Sweep] Could not read interval setting, using default (1h).');
  }

  console.log(`[Auto-Sweep] Scheduler started. Checking every ${interval / 60000} minutes.`);

  sweepTimer = setInterval(async () => {
    try {
      const { Tenant, TenantSetting } = require('../models');
      const { runAutoSweep } = require('../routes/gdrive');

      // Iterate every active tenant, each under its own transaction with the
      // correct search_path, so sweeps land in the right schema.
      const tenants = await Tenant.findAll({ where: { status: 'active' } });
      for (const tenant of tenants) {
        try {
          await runInTenantTx(tenant, async (tx) => {
            const enabled = await TenantSetting.findOne({
              where: { key: 'gdrive_auto_sweep' },
              transaction: tx,
            });
            if (!enabled || enabled.value !== 'true') return;

            const folders = await TenantSetting.findOne({
              where: { key: 'gdrive_folders' },
              transaction: tx,
            });
            if (!folders || !folders.value) return;

            let parsed;
            try {
              parsed = JSON.parse(folders.value);
            } catch {
              return;
            }
            if (!Array.isArray(parsed) || parsed.length === 0) return;

            console.log(`[Auto-Sweep] Running for tenant "${tenant.name}" (${tenant.schemaName})...`);
            const result = await runAutoSweep(tenant.id, tx);
            console.log(`[Auto-Sweep] Done for ${tenant.name}: ${result.newFilesFound} new, ${result.saved} saved, ${result.failed} failed`);
          });
        } catch (tenantErr) {
          console.error(`[Auto-Sweep] Error for tenant ${tenant.name}:`, tenantErr.message);
        }
      }
    } catch (err) {
      console.error('[Auto-Sweep] Error:', err.message);
    }
  }, interval);
}

module.exports = { startSweepScheduler };
