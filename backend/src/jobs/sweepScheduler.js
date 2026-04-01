const DEFAULT_INTERVAL = 60 * 60 * 1000; // 1 hour in ms

const INTERVAL_MAP = {
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '12h': 12 * 60 * 60 * 1000,
  '24h': 24 * 60 * 60 * 1000,
};

let sweepTimer = null;

async function startSweepScheduler() {
  // Clear any existing timer
  if (sweepTimer) {
    clearInterval(sweepTimer);
    sweepTimer = null;
  }

  // Read the configured interval
  let interval = DEFAULT_INTERVAL;
  try {
    const { TenantSetting } = require('../models');
    const intervalSetting = await TenantSetting.findOne({
      where: { tenantId: 1, key: 'gdrive_sweep_interval' },
    });
    if (intervalSetting && intervalSetting.value && INTERVAL_MAP[intervalSetting.value]) {
      interval = INTERVAL_MAP[intervalSetting.value];
    }
  } catch (err) {
    console.log('[Auto-Sweep] Could not read interval setting, using default (1h).');
  }

  console.log(`[Auto-Sweep] Scheduler started. Checking every ${interval / 60000} minutes.`);

  sweepTimer = setInterval(async () => {
    try {
      const { TenantSetting } = require('../models');

      // Check if auto-sweep is enabled
      const enabled = await TenantSetting.findOne({
        where: { key: 'gdrive_auto_sweep', tenantId: 1 },
      });
      if (!enabled || enabled.value !== 'true') {
        return;
      }

      // Check if folders are configured
      const folders = await TenantSetting.findOne({
        where: { key: 'gdrive_folders', tenantId: 1 },
      });
      if (!folders || !folders.value) {
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(folders.value);
      } catch {
        return;
      }
      if (!Array.isArray(parsed) || parsed.length === 0) {
        return;
      }

      console.log('[Auto-Sweep] Starting scheduled sweep...');
      const { runAutoSweep } = require('../routes/gdrive');
      const result = await runAutoSweep(1);
      console.log(`[Auto-Sweep] Done: ${result.newFilesFound} new, ${result.saved} saved, ${result.failed} failed`);
    } catch (err) {
      console.error('[Auto-Sweep] Error:', err.message);
    }
  }, interval);
}

module.exports = { startSweepScheduler };
