#!/usr/bin/env node
/**
 * Additive schema patch: add module_config JSONB column to public.tenants.
 *
 * The column stores per-tenant module/feature visibility toggled by
 * super admins. NULL = all modules enabled (backwards compatible).
 *
 * Idempotent (ADD COLUMN IF NOT EXISTS).
 *
 * Usage:
 *   node scripts/add-tenant-module-config.js
 *   node scripts/add-tenant-module-config.js --dry-run
 */
require('dotenv').config();
const sequelize = require('../src/database');

const DRY_RUN = process.argv.includes('--dry-run');

const STMT = `
  ALTER TABLE public.tenants
    ADD COLUMN IF NOT EXISTS module_config JSONB DEFAULT NULL
`.trim();

(async () => {
  try {
    await sequelize.authenticate();
    if (DRY_RUN) {
      console.log('[dry-run]', STMT);
    } else {
      await sequelize.query(STMT);
      console.log('ok — module_config column added to public.tenants');
    }
    await sequelize.close();
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  }
})();
