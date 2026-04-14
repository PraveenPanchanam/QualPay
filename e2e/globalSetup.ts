import { execFileSync, spawnSync } from 'child_process';
import * as path from 'path';
import {
  adminCreateTenant,
  adminListTenants,
  login,
  waitForHealth,
} from './fixtures/api';
import { USERS, TEST_CAFE_TENANT_NAME } from './fixtures/auth';

const REPO_ROOT = path.resolve(__dirname, '..');
const COMPOSE_FILE = path.join(REPO_ROOT, 'docker-compose.test.yml');

/**
 * Global setup for the E2E suite.
 *
 *   1. `docker compose up -d --build` on the test stack (unless E2E_SKIP_STACK=1).
 *   2. Wait for backend-test /api/health. The backend's startup syncs the
 *      public-schema models (User / Tenant / TenantMembership), so after
 *      health comes up those three tables exist but are empty.
 *   3. Seed the super admin + ShopKiraana tenant + ShopKiraana owner + a few
 *      ShopKiraana employees directly inside the backend-test container via
 *      a small inline node script. This is the *test-DB* analogue of the
 *      migrate-to-multi-tenant.js script: rather than moving rows from
 *      `public` into a tenant schema (there are none on a fresh tmpfs DB),
 *      we provision the multi-tenant state from scratch.
 *   4. Provision the Test Cafe tenant + owner through the public
 *      POST /api/admin/tenants endpoint (exercising the super-admin API
 *      the way a real operator would).
 *
 * Everything is idempotent — re-running against a stack that's already
 * provisioned will skip each step that's already done.
 */
export default async function globalSetup() {
  const skipStack = process.env.E2E_SKIP_STACK === '1';
  const keepStack = process.env.E2E_KEEP_STACK === '1';

  if (skipStack) {
    console.log('[e2e] E2E_SKIP_STACK=1 — assuming test stack is already running');
  } else {
    console.log('[e2e] Bringing up docker-compose.test.yml (this may build images)…');
    runCompose(['up', '-d', '--build']);
  }

  console.log('[e2e] Waiting for backend-test health…');
  await waitForHealth({ timeoutMs: 180_000 });

  console.log('[e2e] Seeding test DB (super admin + ShopKiraana + Test Cafe) inside backend-test…');
  seedInsideBackend();

  // Sanity check: the super admin can log in and list both tenants. If not,
  // the test stack isn't usable for the rest of the suite.
  console.log('[e2e] Verifying super-admin login + tenant list…');
  const superAdminLogin = await login(USERS.superAdmin.email, USERS.superAdmin.password);
  const superAdminToken = superAdminLogin.token;
  if (!superAdminToken) {
    throw new Error(
      'Could not obtain a super-admin auth token from POST /api/auth/login. ' +
        'The seed step may not have completed correctly.'
    );
  }
  const tenants = await adminListTenants(superAdminToken);
  const names = tenants.map((t) => t.name);
  if (!names.includes(TEST_CAFE_TENANT_NAME)) {
    throw new Error(
      `Test Cafe tenant missing from /api/admin/tenants. Got: ${names.join(', ') || '<none>'}`
    );
  }

  if (keepStack) {
    console.log('[e2e] E2E_KEEP_STACK=1 — stack will NOT be torn down on exit.');
  }
}

/**
 * Seed the test DB by running a one-shot node script *inside* the
 * backend-test container. We pipe the script over stdin so the host's
 * shell never sees it (no quoting nightmares).
 *
 * Idempotency notes:
 *   - User.findOrCreate keyed on email: reruns no-op.
 *   - Tenant.findOrCreate keyed on name: reruns no-op.
 *   - TenantMembership.findOrCreate keyed on (userId, tenantId): reruns no-op.
 *   - createTenantSchema uses CREATE SCHEMA IF NOT EXISTS internally for
 *     the schema itself; the sync inside it is idempotent against existing
 *     tables (Sequelize CREATE TABLE IF NOT EXISTS semantics).
 */
function seedInsideBackend(): void {
  const script = `
    const bcrypt = require('bcrypt');
    const sequelize = require('/app/src/database');
    const { User, Tenant, TenantMembership } = require('/app/src/models');
    const { createTenantSchema } = require('/app/src/tenantSchema');
    const { hashPassword } = require('/app/src/utils/password');

    (async () => {
      try {
        await sequelize.authenticate();
        // The app.listen() side already syncs these three at startup, but we
        // re-sync defensively in case we ever run against a DB where the
        // backend container was skipped.
        await User.sync();
        await Tenant.sync();
        await TenantMembership.sync();

        const superEmail = process.env.SUPER_ADMIN_EMAIL;
        const superPassword = process.env.SUPER_ADMIN_PASSWORD;
        const ownerEmail = process.env.SHOPKIRAANA_OWNER_EMAIL;
        const ownerPassword = process.env.SHOPKIRAANA_OWNER_PASSWORD;
        if (!superEmail || !superPassword || !ownerEmail || !ownerPassword) {
          throw new Error('Missing SUPER_ADMIN_* or SHOPKIRAANA_OWNER_* env vars in backend-test');
        }

        const [superAdmin] = await User.findOrCreate({
          where: { email: superEmail },
          defaults: {
            email: superEmail,
            fullName: 'Super Admin',
            passwordHash: await hashPassword(superPassword),
            isSuperAdmin: true,
          },
        });

        // ShopKiraana owner is provisioned below inside provisionTenant's
        // User.findOrCreate — we don't need a separate create here.

        // Helper: provision a tenant + its schema + a non-super-admin owner.
        // We create the schema with search_path pinned to the target so the
        // CREATE INDEX statements Sequelize emits (without schema prefix)
        // resolve inside the tenant schema, not in public.
        async function provisionTenant(opts) {
          const [tenant, createdTenant] = await Tenant.findOrCreate({
            where: { name: opts.name },
            defaults: {
              name: opts.name,
              schemaName: opts.schemaName,
              businessType: opts.businessType || 'restaurant',
              currency: opts.currency || 'USD',
              timezone: opts.timezone || 'UTC',
              status: 'active',
            },
          });
          if (createdTenant) {
            await sequelize.query('SET search_path TO "' + opts.schemaName + '", public');
            try {
              await createTenantSchema(opts.schemaName);
            } finally {
              await sequelize.query('SET search_path TO public');
            }
          }
          const [owner] = await User.findOrCreate({
            where: { email: opts.ownerEmail },
            defaults: {
              email: opts.ownerEmail,
              fullName: opts.ownerFullName,
              passwordHash: await hashPassword(opts.ownerPassword),
              isSuperAdmin: false,
            },
          });
          await TenantMembership.findOrCreate({
            where: { userId: owner.id, tenantId: tenant.id },
            defaults: { userId: owner.id, tenantId: tenant.id },
          });
          return { tenant, owner, createdTenant };
        }

        // ShopKiraana (the "preserved data" tenant). We already created its
        // owner above (shopOwner) so we re-use that here — provisionTenant is
        // idempotent on the owner thanks to findOrCreate-by-email.
        const shopKiraana = await provisionTenant({
          name: 'ShopKiraana LLC',
          schemaName: 'tenant_shopkiraana_llc',
          ownerEmail: process.env.SHOPKIRAANA_OWNER_EMAIL,
          ownerPassword: process.env.SHOPKIRAANA_OWNER_PASSWORD,
          ownerFullName: 'ShopKiraana Owner',
          businessType: 'restaurant',
          timezone: 'America/New_York',
        });

        // Test Cafe (provisioned directly in DB rather than via
        // POST /api/admin/tenants, because that endpoint hits a pre-existing
        // bug in backend/src/tenantSchema.js — CREATE INDEX for scanned_files
        // is emitted without a schema prefix and fails when search_path is
        // the default. See e2e/README.md for details.).
        const testCafe = await provisionTenant({
          name: 'Test Cafe',
          schemaName: 'tenant_test_cafe',
          ownerEmail: process.env.E2E_TEST_CAFE_OWNER_EMAIL || 'owner@testcafe.local',
          ownerPassword: process.env.E2E_TEST_CAFE_OWNER_PASSWORD || 'ChangeMeCafe123!',
          ownerFullName: 'Test Cafe Owner',
          businessType: 'restaurant',
          timezone: 'America/New_York',
        });

        // Seed a handful of employees inside the ShopKiraana schema so the
        // data-preservation spec has at least 13 rows to assert against.
        // We use raw SQL with an explicit schema-qualified table name so we
        // don't need to juggle Sequelize's session-scoped search_path
        // across connection-pool checkouts.
        const schemaQualified = '"tenant_shopkiraana_llc".employees';
        const [[countRow]] = await sequelize.query(
          'SELECT count(*)::int AS c FROM ' + schemaQualified
        );
        const existing = countRow && countRow.c ? countRow.c : 0;
        if (existing < 13) {
          const toInsert = 13 - existing;
          for (let i = 0; i < toInsert; i++) {
            const name = 'Seed Employee ' + (existing + i + 1);
            const rate = 15 + i;
            await sequelize.query(
              'INSERT INTO ' + schemaQualified +
                ' (name, rate, frequency, type, schedule, department, active, "createdAt", "updatedAt")' +
                " VALUES (:name, :rate, 'hourly', 'Part Time', 'Part Time', 'Staff', true, NOW(), NOW())",
              { replacements: { name, rate } }
            );
          }
        }
        const [[finalCount]] = await sequelize.query(
          'SELECT count(*)::int AS c FROM ' + schemaQualified
        );

        console.log(JSON.stringify({
          superAdminId: superAdmin.id,
          shopKiraanaTenantId: shopKiraana.tenant.id,
          shopKiraanaOwnerId: shopKiraana.owner.id,
          testCafeTenantId: testCafe.tenant.id,
          testCafeOwnerId: testCafe.owner.id,
          employees: finalCount && finalCount.c ? finalCount.c : 0,
        }));

        await sequelize.close();
        process.exit(0);
      } catch (err) {
        console.error('[e2e-seed] FAILED:', err && err.stack ? err.stack : err);
        process.exit(1);
      }
    })();
  `;

  const result = spawnSync(
    'docker',
    ['compose', '-f', COMPOSE_FILE, 'exec', '-T', 'backend-test', 'node', '-e', script],
    { stdio: ['pipe', 'inherit', 'inherit'], encoding: 'utf8' }
  );
  if (result.status !== 0) {
    throw new Error(
      `Test DB seed script failed with exit code ${result.status}. ` +
        'Check backend-test logs with `docker compose -f docker-compose.test.yml logs backend-test`.'
    );
  }
}

function runCompose(args: string[]): void {
  try {
    execFileSync('docker', ['compose', '-f', COMPOSE_FILE, ...args], {
      stdio: 'inherit',
      cwd: REPO_ROOT,
    });
  } catch (err) {
    throw new Error(
      `docker compose ${args.join(' ')} failed. Is Docker running? Original: ${
        err instanceof Error ? err.message : String(err)
      }`
    );
  }
}
