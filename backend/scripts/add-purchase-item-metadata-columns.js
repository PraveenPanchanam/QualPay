#!/usr/bin/env node
/**
 * Additive schema patch: add 5 OCR-metadata columns to every tenant's
 * purchase_items table.
 *
 *   "rawDescription" TEXT
 *   upc              VARCHAR(255)
 *   sku              VARCHAR(255)
 *   brand            VARCHAR(255)
 *   size             VARCHAR(255)
 *
 * These are the columns added in src/models/PurchaseItem.js. New tenants
 * provisioned via createTenantSchema() already get them via Sequelize sync.
 * This script brings existing tenant schemas into sync.
 *
 * Safety properties:
 *   - All 5 statements use ADD COLUMN IF NOT EXISTS -> idempotent.
 *   - Each tenant is patched inside its own transaction. A failure on one
 *     tenant rolls that tenant back but does not affect others.
 *   - Schema names are validated via assertSafeSchemaName before any SQL
 *     interpolation. Only values that survive `^[a-z0-9_]{1,63}$` are used.
 *   - Reads the tenant list from public.tenants — no env-driven schema list.
 *   - --dry-run prints the planned statements without executing.
 *
 * Usage:
 *   node scripts/add-purchase-item-metadata-columns.js
 *   node scripts/add-purchase-item-metadata-columns.js --dry-run
 *
 * Rollback (per tenant, if ever needed):
 *   ALTER TABLE "<schema>"."purchase_items"
 *     DROP COLUMN IF EXISTS "rawDescription",
 *     DROP COLUMN IF EXISTS upc,
 *     DROP COLUMN IF EXISTS sku,
 *     DROP COLUMN IF EXISTS brand,
 *     DROP COLUMN IF EXISTS size;
 */
require('dotenv').config();
const sequelize = require('../src/database');
const { Tenant } = require('../src/models');
const { assertSafeSchemaName } = require('../src/tenantSchema');

const DRY_RUN = process.argv.includes('--dry-run');

function buildAlterStatement(schemaName) {
  assertSafeSchemaName(schemaName);
  return `
    ALTER TABLE "${schemaName}"."purchase_items"
      ADD COLUMN IF NOT EXISTS "rawDescription" TEXT,
      ADD COLUMN IF NOT EXISTS upc   VARCHAR(255),
      ADD COLUMN IF NOT EXISTS sku   VARCHAR(255),
      ADD COLUMN IF NOT EXISTS brand VARCHAR(255),
      ADD COLUMN IF NOT EXISTS size  VARCHAR(255)
  `.trim();
}

async function patchTenant(tenant) {
  const { id, name, schemaName } = tenant;
  const stmt = buildAlterStatement(schemaName);

  if (DRY_RUN) {
    console.log(`[dry-run] ${name} (${schemaName}):`);
    console.log(`          ${stmt.replace(/\s+/g, ' ')}`);
    return { id, schemaName, status: 'dry-run' };
  }

  try {
    await sequelize.transaction(async (tx) => {
      await sequelize.query(stmt, { transaction: tx });
    });
    console.log(`  ok    ${name} (${schemaName})`);
    return { id, schemaName, status: 'ok' };
  } catch (err) {
    console.error(`  FAIL  ${name} (${schemaName}): ${err.message}`);
    return { id, schemaName, status: 'failed', error: err.message };
  }
}

(async () => {
  try {
    await sequelize.authenticate();

    const tenants = await Tenant.findAll({
      attributes: ['id', 'name', 'schemaName', 'status'],
      order: [['name', 'ASC']],
    });

    if (tenants.length === 0) {
      console.log('No tenants found. Nothing to do.');
      process.exit(0);
    }

    console.log(`-> Patching ${tenants.length} tenant schema(s)${DRY_RUN ? ' [dry-run]' : ''}`);
    const results = [];
    for (const t of tenants) {
      results.push(await patchTenant(t));
    }

    const ok = results.filter((r) => r.status === 'ok').length;
    const failed = results.filter((r) => r.status === 'failed').length;
    const dry = results.filter((r) => r.status === 'dry-run').length;

    console.log(`\nSummary: ${ok} ok, ${failed} failed${dry ? `, ${dry} dry-run` : ''}`);
    await sequelize.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Migration aborted:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
})();
