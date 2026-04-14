#!/usr/bin/env node
/**
 * One-time migration: single-tenant -> multi-tenant.
 *
 * Moves all domain tables from `public` into `tenant_shopkiraana_llc` using
 * `ALTER TABLE ... SET SCHEMA` (metadata-only; zero row copy). Creates
 * public.users / public.tenants / public.tenant_memberships via Sequelize
 * `sync`, then seeds the Super Admin user, the ShopKiraana Owner user, the
 * ShopKiraana Tenant row, and the Owner's TenantMembership.
 *
 * Safety properties:
 *   - All DDL (schema move, seeds, row-count assertion) runs in ONE
 *     Sequelize-managed transaction. Any throw inside -> ROLLBACK.
 *   - Pre-flight captures row counts in `public.*`; post-flight re-counts
 *     in `tenant_shopkiraana_llc.*` INSIDE the transaction. Mismatch -> throw
 *     -> rollback.
 *   - Idempotency guard: if `public.tenant_memberships` already exists the
 *     script aborts before touching anything.
 *   - Pre-flight `pg_dump` backup is taken BEFORE any DDL. We use
 *     `execFileSync` (no shell) to avoid any possibility of argument
 *     injection via env vars.
 *   - Schema name is a constant, validated by `assertSafeSchemaName` before
 *     every SQL interpolation.
 *   - User / env-derived values are only ever passed via `replacements`.
 *   - The only table we DROP is the legacy `public.tenants` single-row stub,
 *     and only after capturing its contents into memory. No domain table is
 *     ever dropped.
 *
 * Required env:
 *   JWT_SECRET
 *   SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD
 *   SHOPKIRAANA_OWNER_EMAIL, SHOPKIRAANA_OWNER_PASSWORD
 *   DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME  (same as the app uses)
 *
 * This script is intended to be run exactly once, by an operator, against
 * the production DB, with a separate manual backup already in hand.
 */
require('dotenv').config();
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const sequelize = require('../src/database');
const { hashPassword } = require('../src/utils/password');
const { assertSafeSchemaName } = require('../src/tenantSchema');

const SHOPKIRAANA_NAME = 'ShopKiraana LLC';
const SHOPKIRAANA_SCHEMA = 'tenant_shopkiraana_llc';

// Domain tables to move from public -> tenant schema.
//
// This list MUST stay in sync with TENANT_SCOPED_MODELS in
// src/models/index.js. Each entry here is the DB table name (the `tableName`
// option on the model, NOT the model class name). Missing entries means
// that table's rows are silently left behind in `public` -- a data-loss bug
// disguised as a successful migration. Every entry below was verified by
// reading the model file directly.
//
//   Model          -> tableName
//   Employee       -> employees
//   Shift          -> shifts
//   ShiftTemplate  -> shift_templates
//   TimeEntry      -> time_entries
//   Role           -> roles
//   RolePrivilege  -> role_privileges
//   Vendor         -> vendors
//   ItemCatalog    -> item_catalog        (singular -- not "item_catalogs")
//   Purchase       -> purchases
//   PurchaseItem   -> purchase_items
//   TenantSetting  -> tenant_settings
//   ScannedFile    -> scanned_files
const DOMAIN_TABLES = [
  'employees',
  'shifts',
  'shift_templates',
  'time_entries',
  'roles',
  'role_privileges',
  'vendors',
  'item_catalog',
  'purchases',
  'purchase_items',
  'tenant_settings',
  'scanned_files',
];

function requireEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env var: ${name}`);
  return v;
}

async function tableExists(schema, table) {
  const [rows] = await sequelize.query(
    `SELECT 1
       FROM information_schema.tables
      WHERE table_schema = :schema
        AND table_name = :table`,
    { replacements: { schema, table } }
  );
  return rows.length > 0;
}

async function countRows(schema, table, { transaction } = {}) {
  // schema is validated by assertSafeSchemaName at script entry.
  // table comes exclusively from the DOMAIN_TABLES whitelist constant above.
  // Neither is user- or env-derived, so quoting here is belt-and-suspenders.
  assertSafeSchemaName(schema);
  const [rows] = await sequelize.query(
    `SELECT count(*)::int AS c FROM "${schema}"."${table}"`,
    { transaction }
  );
  return rows[0].c;
}

async function preflight() {
  console.log('-> Pre-flight checks');

  // Validate the target schema name once, up front. Every subsequent
  // interpolation of SHOPKIRAANA_SCHEMA re-asserts, but fail fast here.
  assertSafeSchemaName(SHOPKIRAANA_SCHEMA);

  // Idempotency guard: if public.tenant_memberships already exists, the
  // migration has already run (or partially run). Refuse to proceed -- a
  // second run would create a second Tenant row and re-seed users.
  if (await tableExists('public', 'tenant_memberships')) {
    throw new Error(
      'public.tenant_memberships already exists -- migration has already run. Aborting.'
    );
  }

  // Also abort if the target schema already exists. createTenantSchema
  // elsewhere uses IF NOT EXISTS, but here we want a clean, loud failure
  // rather than silently sharing a schema with stale state.
  const [schemaRows] = await sequelize.query(
    `SELECT 1 FROM information_schema.schemata WHERE schema_name = :schema`,
    { replacements: { schema: SHOPKIRAANA_SCHEMA } }
  );
  if (schemaRows.length > 0) {
    throw new Error(
      `Schema "${SHOPKIRAANA_SCHEMA}" already exists -- migration has already run. Aborting.`
    );
  }

  // Required env vars. Fail fast before we take a backup or touch DDL.
  requireEnv('JWT_SECRET');
  requireEnv('SUPER_ADMIN_EMAIL');
  requireEnv('SUPER_ADMIN_PASSWORD');
  requireEnv('SHOPKIRAANA_OWNER_EMAIL');
  requireEnv('SHOPKIRAANA_OWNER_PASSWORD');

  // CREATE EXTENSION must run OUTSIDE a transaction on some Postgres
  // versions / configurations. Do it here, before we open the migration
  // transaction. Both extensions are idempotent via IF NOT EXISTS.
  await sequelize.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
  await sequelize.query(`CREATE EXTENSION IF NOT EXISTS citext`);

  // pg_dump backup. execFileSync (NOT execSync) so arguments are passed
  // directly to the process -- no shell expansion, no injection surface.
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupDir = path.resolve(__dirname, '..', 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `pre-multi-tenant-${stamp}.sql`);
  const { DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME } = process.env;
  console.log(`   Writing backup to ${backupFile}`);
  execFileSync(
    'pg_dump',
    [
      '-h', DB_HOST || 'db',
      '-p', String(DB_PORT || 5432),
      '-U', DB_USER || 'qualpay',
      '-d', DB_NAME || 'qualpay',
      '-f', backupFile,
    ],
    {
      env: { ...process.env, PGPASSWORD: DB_PASSWORD || '' },
      stdio: 'inherit',
    }
  );

  // Capture pre-migration row counts. Only tables that actually exist in
  // public are counted -- a fresh install may not have every domain table
  // populated, and that's fine. Post-flight will re-count the SAME set.
  const counts = {};
  for (const tbl of DOMAIN_TABLES) {
    if (await tableExists('public', tbl)) {
      counts[tbl] = await countRows('public', tbl);
    } else {
      console.log(`   (note) public."${tbl}" does not exist -- skipping`);
    }
  }
  console.log('   Pre-migration row counts:', counts);

  // Capture the legacy single-row tenants stub (if present) so we can
  // carry forward business_type / etc. onto the new Tenant row. After
  // that capture we are free to DROP the legacy table inside the tx.
  let legacyTenant = null;
  if (await tableExists('public', 'tenants')) {
    const [rows] = await sequelize.query(`SELECT * FROM public.tenants LIMIT 1`);
    legacyTenant = rows[0] || null;
  }
  console.log('   Legacy tenant row:', legacyTenant);

  return { counts, legacyTenant, backupFile };
}

async function runTransaction({ counts, legacyTenant }) {
  console.log('-> Running migration transaction');

  // Stash the seeded IDs so postflight / the final summary can print them
  // even though they were created inside the transaction callback.
  const summary = {
    superAdminId: null,
    ownerId: null,
    tenantId: null,
    movedTables: [],
    droppedFks: [],
  };

  await sequelize.transaction(async (tx) => {
    assertSafeSchemaName(SHOPKIRAANA_SCHEMA);
    await sequelize.query(
      `CREATE SCHEMA "${SHOPKIRAANA_SCHEMA}"`,
      { transaction: tx }
    );

    // Any FK whose `confrelid` points at public.tenants must be dropped
    // before we DROP public.tenants. We have to fetch this list dynamically
    // because different environments may have different FK names (Sequelize
    // auto-generates them and migrations may have re-created them).
    //
    // Only runs if public.tenants exists; a fresh-install DB may not have
    // the legacy stub table at all.
    if (await tableExists('public', 'tenants')) {
      const [fks] = await sequelize.query(
        `SELECT conname,
                conrelid::regclass::text AS tbl
           FROM pg_constraint
          WHERE contype = 'f'
            AND confrelid = 'public.tenants'::regclass`,
        { transaction: tx }
      );
      for (const fk of fks) {
        // conname / tbl are pg_constraint / regclass identifiers, NOT user
        // input. Still quoted as defense-in-depth.
        await sequelize.query(
          `ALTER TABLE ${fk.tbl} DROP CONSTRAINT "${fk.conname}"`,
          { transaction: tx }
        );
        summary.droppedFks.push(`${fk.tbl}.${fk.conname}`);
      }
    }

    // Move each domain table. ALTER TABLE ... SET SCHEMA is metadata-only:
    // Postgres rewrites the table's pg_class.relnamespace and that's it.
    // Zero rows are copied; existing data is guaranteed untouched.
    for (const tbl of DOMAIN_TABLES) {
      if (await tableExists('public', tbl)) {
        await sequelize.query(
          `ALTER TABLE public."${tbl}" SET SCHEMA "${SHOPKIRAANA_SCHEMA}"`,
          { transaction: tx }
        );
        summary.movedTables.push(tbl);
      }
    }

    // Drop the legacy single-row tenants stub. Its contents were already
    // captured into `legacyTenant` during preflight, so this is a safe
    // metadata drop. CASCADE is redundant now that we dropped the FKs
    // above, but harmless -- and protective if pg_constraint missed any.
    if (await tableExists('public', 'tenants')) {
      await sequelize.query(
        `DROP TABLE public.tenants CASCADE`,
        { transaction: tx }
      );
    }

    // Create the new public-schema tables. Require models lazily so a parse
    // error in a model file doesn't crash the script before we've even
    // captured backup / row counts.
    const { User, Tenant, TenantMembership } = require('../src/models');
    await User.sync({ transaction: tx });
    await Tenant.sync({ transaction: tx });
    await TenantMembership.sync({ transaction: tx });

    // Seed the ShopKiraana tenant row.
    const tenantRow = await Tenant.create(
      {
        name: SHOPKIRAANA_NAME,
        schemaName: SHOPKIRAANA_SCHEMA,
        businessType: legacyTenant
          ? legacyTenant.business_type || legacyTenant.businessType || null
          : null,
        currency: 'USD',
        timezone: 'UTC',
        status: 'active',
      },
      { transaction: tx }
    );
    summary.tenantId = tenantRow.id;

    // Seed the platform Super Admin.
    const superAdmin = await User.create(
      {
        email: process.env.SUPER_ADMIN_EMAIL,
        passwordHash: await hashPassword(process.env.SUPER_ADMIN_PASSWORD),
        fullName: 'Super Admin',
        isSuperAdmin: true,
      },
      { transaction: tx }
    );
    summary.superAdminId = superAdmin.id;

    // Seed the ShopKiraana owner.
    const owner = await User.create(
      {
        email: process.env.SHOPKIRAANA_OWNER_EMAIL,
        passwordHash: await hashPassword(process.env.SHOPKIRAANA_OWNER_PASSWORD),
        fullName: 'ShopKiraana Owner',
        isSuperAdmin: false,
      },
      { transaction: tx }
    );
    summary.ownerId = owner.id;

    await TenantMembership.create(
      {
        userId: owner.id,
        tenantId: tenantRow.id,
      },
      { transaction: tx }
    );

    // Post-flight row-count assertion, still INSIDE the transaction. A
    // mismatch throws, which rolls everything back -- the schema move,
    // the seeded users, the whole thing. No partial state can survive.
    for (const [tbl, expected] of Object.entries(counts)) {
      const actual = await countRows(SHOPKIRAANA_SCHEMA, tbl, { transaction: tx });
      if (actual !== expected) {
        console.error(
          `   MISMATCH on "${tbl}": expected ${expected}, got ${actual}`
        );
        throw new Error(
          `Row count mismatch for ${tbl}: expected ${expected}, got ${actual}`
        );
      }
    }
    console.log('   Row count assertion passed for all tables.');
    console.log(`   Moved tables: ${summary.movedTables.join(', ') || '(none)'}`);
    console.log(`   Dropped FKs:  ${summary.droppedFks.join(', ') || '(none)'}`);
    console.log('   Super Admin ID:        ', summary.superAdminId);
    console.log('   ShopKiraana Owner ID:  ', summary.ownerId);
    console.log('   ShopKiraana Tenant ID: ', summary.tenantId);
  });

  console.log('-> Migration transaction committed');
  return summary;
}

async function postflight() {
  console.log('-> Post-commit sanity checks');
  // Set search_path so Sequelize models resolve to the tenant schema. This
  // mirrors what the request-scoped middleware will do in normal operation.
  assertSafeSchemaName(SHOPKIRAANA_SCHEMA);
  await sequelize.query(`SET search_path TO "${SHOPKIRAANA_SCHEMA}", public`);
  const { Employee, Shift } = require('../src/models');
  const empCount = await Employee.count();
  const shiftCount = await Shift.count();
  console.log(`   Employees resolved via search_path: ${empCount}`);
  console.log(`   Shifts resolved via search_path:    ${shiftCount}`);
}

(async () => {
  try {
    const state = await preflight();
    const summary = await runTransaction(state);
    await postflight();
    console.log('\nMigration complete.');
    console.log('  Backup file:           ', state.backupFile);
    console.log('  Super Admin ID:        ', summary.superAdminId);
    console.log('  ShopKiraana Owner ID:  ', summary.ownerId);
    console.log('  ShopKiraana Tenant ID: ', summary.tenantId);
    console.log('  Tenant schema:         ', SHOPKIRAANA_SCHEMA);
    process.exit(0);
  } catch (err) {
    console.error('\nMigration FAILED:', err.message);
    console.error(err.stack);
    process.exit(1);
  }
})();
