# Multi-Tenant Implementation — Design

**Date:** 2026-04-13
**Status:** Approved for planning
**Author:** Brainstormed with Claude (superpowers:brainstorming)

---

## 1. Goals & Constraints

### Goal
Convert QualPay from a single-tenant Express/Sequelize/Postgres app into a true multi-tenant SaaS. Multiple unrelated companies share one deployment, with full data isolation between them.

### Hard constraints
- **Existing data must be preserved byte-for-byte.** No table drops. No data copies. Existing seeded employees, shifts, time entries, purchases, vendors, scanned files, roles, and role privileges must all remain accessible through the app after migration, unchanged.
- **Existing role/privilege config is not touched.** The `Role`, `RolePrivilege`, and `Employee.roleId` mechanism continues to define what a user can do inside a tenant. Multi-tenancy is layered on top.
- **Migration is zero-row-copy and atomic.** All or nothing, via `ALTER TABLE ... SET SCHEMA` (a Postgres metadata-only rename).

### Non-goals for this spec
- Self-serve tenant signup (deferred — Super Admin provisions tenants)
- Password reset / forgot password flows
- Email verification
- Invitation-by-email flow (Super Admin creates users directly)
- OAuth / social login
- Refresh tokens, token revocation
- Billing / subscription management
- Cross-tenant analytics, audit logging
- Load testing, penetration testing

---

## 2. Decisions (summary)

| Decision | Choice | Rationale |
|---|---|---|
| Product model | True SaaS (unrelated companies) | User choice |
| Auth stack | Roll-your-own JWT on existing Express | Keeps Postgres + Sequelize; no new infra |
| Isolation model | Schema-per-tenant in a single Postgres | Strong isolation; per-tenant export/delete is trivial |
| User model | Global `public.users` + `public.tenant_memberships` | Supports Super Admin, Multi-Tenant, and Single-Tenant users |
| Role/permission | Existing `Role` / `RolePrivilege` in-tenant (untouched) | Explicit user requirement |
| Signup | Super Admin provisions tenants (no public signup) | Keeps scope tight; self-serve can be added later without schema change |
| Existing data | Migrated in-place into tenant **"ShopKiraana LLC"** | User choice; preserves working dev state |

---

## 3. Architecture

### Two schema layers in one Postgres database

**Public schema (platform-wide):**
- `public.users` — global identity
- `public.tenants` — tenant registry
- `public.tenant_memberships` — user ↔ tenant join

**Per-tenant schemas (one per tenant):**
- `tenant_shopkiraana_llc`, `tenant_<slug>`, etc.
- Each contains an identical set of domain tables: `employees`, `shifts`, `time_entries`, `roles`, `role_privileges`, `vendors`, `items`, `purchases`, `purchase_items`, `scanned_files`, `tenant_settings`, `shift_templates`
- Schemas are fully isolated from each other

### Request lifecycle

1. Client sends request with `Authorization: Bearer <jwt>`
2. `authMiddleware` verifies JWT signature and expiry; extracts `{ userId, tenantId, isSuperAdmin }`
3. `tenantScopeMiddleware` opens a Sequelize transaction, runs `SET LOCAL search_path TO tenant_<schema_name>, public` on it, attaches the transaction to `req.tx`
4. Route handlers use a helper (`withTx(req, async t => ...)`) that threads `req.tx` into every Sequelize call
5. Models resolve tables via `search_path`, so `Employee.findAll({ transaction: t })` automatically hits the right tenant schema
6. On response, middleware commits the transaction (rolls back on error)

### Why `search_path` switching

Existing route code (`Employee.findAll()`, `Shift.create(...)`) has no tenant filter. Refactoring every call to inject `tenant_id` would be a large, error-prone change and a perpetual leak risk. `search_path` makes isolation the database's job, not each route's. A missed route call either hits the correct tenant schema or errors out — it cannot silently leak data from another tenant.

### Super Admin mode

- When JWT has `isSuperAdmin:true, tenantId:null`, `tenantScopeMiddleware` sets `search_path` to just `public`
- Tenant-scoped queries error out (table not found in `public`) — this is intentional: surfaces accidental cross-tenant access as an error, never as a silent empty result
- Super Admin can "enter" any tenant by calling `POST /api/auth/switch-tenant { tenantId }` to get a re-issued JWT

---

## 4. Data Model (public schema)

### Tables to create

```
public.users
├── id             (uuid, PK, default gen_random_uuid())
├── email          (citext, unique, not null)           -- case-insensitive
├── password_hash  (text, not null)                     -- bcrypt, cost 12
├── full_name      (text, not null)
├── is_super_admin (boolean, default false, not null)
├── created_at     (timestamptz, default now(), not null)
└── updated_at     (timestamptz, default now(), not null)

public.tenants
├── id            (uuid, PK, default gen_random_uuid())
├── name          (text, not null)                      -- e.g. "ShopKiraana LLC"
├── schema_name   (text, unique, not null)              -- e.g. "tenant_shopkiraana_llc"
├── business_type (text, nullable)
├── currency      (text, default 'USD', not null)
├── timezone      (text, default 'UTC', not null)
├── status        (text check in 'active','suspended', default 'active', not null)
├── created_at    (timestamptz, default now(), not null)
└── updated_at    (timestamptz, default now(), not null)

public.tenant_memberships
├── id         (uuid, PK, default gen_random_uuid())
├── user_id    (uuid, FK → public.users(id) ON DELETE CASCADE, not null)
├── tenant_id  (uuid, FK → public.tenants(id) ON DELETE CASCADE, not null)
├── created_at (timestamptz, default now(), not null)
└── UNIQUE (user_id, tenant_id)
```

### Notes
- `schema_name` is derived from `name` at creation (lowercased, non-alphanumeric → `_`, prefixed with `tenant_`, deduplicated against existing schemas) and stored. Renaming the display `name` later does not change `schema_name`.
- `status='suspended'` blocks login/tenant-switch for that tenant without any data deletion.
- No `role` column on `tenant_memberships`. "What can this user do?" is answered by the existing in-tenant `Role` / `RolePrivilege` / `Employee.roleId` mechanism.
- UUIDs for new tables (non-guessable in Super Admin URLs). Existing domain tables keep their integer PKs — no changes.

### Existing domain tables
No column changes. Tables are moved as-is from `public` into `tenant_shopkiraana_llc` during migration (Section 6).

---

## 5. Auth Flow

### Login — `POST /api/auth/login`

Request: `{ email, password }`

Flow:
1. Look up `public.users` by email (citext, case-insensitive)
2. Verify password via bcrypt; on failure, return 401 (generic message, no enumeration)
3. Load the user's memberships from `public.tenant_memberships` and check `is_super_admin`
4. Branch on user type:
   - **Single-tenant member** (1 membership, not super admin): issue JWT with `{ userId, tenantId, isSuperAdmin:false }`, return `{ token, user, tenant }`
   - **Super Admin** (`is_super_admin=true`): issue JWT with `{ userId, tenantId:null, isSuperAdmin:true }`, return `{ token, user, tenants: [...all active tenants] }`
   - **Multi-tenant member** (2+ memberships, not super admin): issue short-lived (5 min) pre-auth token, return `{ preAuthToken, tenants: [...user's memberships] }` — client must call select-tenant next

### Select tenant — `POST /api/auth/select-tenant`

Request: `{ tenantId }` with `Authorization: Bearer <preAuthToken OR existingJwt>`

Flow:
1. Verify token
2. Verify the user has a membership for `tenantId` (or is Super Admin)
3. Verify tenant is `active`
4. Issue full JWT with chosen `tenantId`, return `{ token, tenant }`

### Switch tenant (same endpoint as select-tenant)

Used by Super Admin and Multi-Tenant Members to change active tenant mid-session. Same validation path.

### JWT format

- Signed HS256 with `JWT_SECRET` (new env var)
- Payload: `{ userId, tenantId, isSuperAdmin, iat, exp }`
- Expiry: 12 hours (MVP — no refresh flow)
- Client stores in `localStorage`, sends on every request

### Logout

Client drops the JWT. No server-side revocation in MVP; 12-hour expiry is the backstop.

### Error handling

- `401` on auth failures (invalid credentials, expired token, malformed token)
- `403` on authorization failures (user not a member of requested tenant, tenant suspended)
- `404` on cross-tenant resource access attempts (do not leak existence via 403)

---

## 6. Migration to "ShopKiraana LLC"

One-time script: `backend/scripts/migrate-to-multi-tenant.js`. Run once as part of the deploy that ships multi-tenancy.

### Data safety guarantees

- **No table is dropped** (except the legacy `public.tenants` single-row stub, whose content — `business_type` — is read into memory first and written into the new `public.tenants` registry row)
- **No row is copied or modified.** `ALTER TABLE ... SET SCHEMA` is a metadata-only operation in Postgres
- **All DDL runs in a single transaction.** Mismatch on any post-flight check → `ROLLBACK`
- **Pre-flight `pg_dump` backup** written to `backups/pre-multi-tenant-<timestamp>.sql` before any DDL runs
- **Post-flight row-count assertion** against pre-flight counts, inside the transaction, before commit
- **Idempotency:** script checks for `public.tenant_memberships` at start; if present, exits with "already migrated"

### Step-by-step

**Pre-flight (outside transaction):**
1. Fail fast unless env vars are set: `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SHOPKIRAANA_OWNER_EMAIL`, `SHOPKIRAANA_OWNER_PASSWORD`, `JWT_SECRET`
2. Abort if `public.tenant_memberships` already exists
3. Ensure required Postgres extensions exist: `CREATE EXTENSION IF NOT EXISTS pgcrypto` (for `gen_random_uuid()`) and `CREATE EXTENSION IF NOT EXISTS citext` (for case-insensitive email column)
4. `pg_dump` full DB to `backups/pre-multi-tenant-<ISO8601>.sql`
5. Record row counts for: `employees`, `shifts`, `time_entries`, `roles`, `role_privileges`, `vendors`, `items`, `purchases`, `purchase_items`, `scanned_files`, `tenant_settings`, `shift_templates`
6. Read the single existing `public.tenants` row into memory (capture `businessType`)

**Transaction BEGIN:**

7. `CREATE SCHEMA tenant_shopkiraana_llc`
8. For each domain table in the recorded list: `ALTER TABLE public.<name> SET SCHEMA tenant_shopkiraana_llc`
9. `DROP TABLE public.tenants` (the legacy single-row stub; content was captured in step 6)
10. Create new `public.users`, `public.tenants`, `public.tenant_memberships` tables with schemas from Section 4
11. Insert `public.tenants` row: `{ name: 'ShopKiraana LLC', schema_name: 'tenant_shopkiraana_llc', business_type: <captured>, currency: 'USD', timezone: 'UTC', status: 'active' }`
12. Insert Super Admin into `public.users`: `{ email: $SUPER_ADMIN_EMAIL, password_hash: bcrypt($SUPER_ADMIN_PASSWORD), full_name: 'Super Admin', is_super_admin: true }`
13. Insert ShopKiraana Owner into `public.users`: `{ email: $SHOPKIRAANA_OWNER_EMAIL, password_hash: bcrypt($SHOPKIRAANA_OWNER_PASSWORD), full_name: 'ShopKiraana Owner', is_super_admin: false }`
14. Insert `public.tenant_memberships` row linking the Owner to the ShopKiraana tenant
15. **Post-flight assertion:** for every moved table, `SELECT count(*) FROM tenant_shopkiraana_llc.<name>` must equal the pre-flight count. Any mismatch → raise error (transaction rolls back)

**Transaction COMMIT** (only if assertions pass)

**Post-commit sanity checks:**

16. Boot a minimal Sequelize instance, set `search_path` to `tenant_shopkiraana_llc, public`, run `Employee.count()`, `Shift.count()`, etc. — confirm models resolve correctly
17. Print summary: row counts, new tenant ID, Super Admin email, Owner email

### Rollback plan

If something goes wrong after commit:
1. `psql $DATABASE_URL < backups/pre-multi-tenant-<timestamp>.sql` restores pre-migration state
2. Redeploy previous backend image

---

## 7. Backend Changes

### New files
- `backend/src/middleware/authMiddleware.js` — verifies JWT, attaches `req.auth = { userId, tenantId, isSuperAdmin }`
- `backend/src/middleware/tenantScopeMiddleware.js` — opens transaction, sets `SET LOCAL search_path`, attaches `req.tx`, commits/rolls back around the response
- `backend/src/utils/withTx.js` — helper that threads `req.tx` into Sequelize calls
- `backend/src/utils/schemaName.js` — slug generator for `schema_name`
- `backend/src/utils/password.js` — bcrypt wrappers
- `backend/src/utils/jwt.js` — sign/verify wrappers
- `backend/src/tenantSchema.js` — `createTenantSchema(sequelize, schemaName)`: runs `sequelize.sync({ schema })` for all domain models
- `backend/src/models/User.js`, `backend/src/models/TenantMembership.js` — new Sequelize models, hardcoded to `schema: 'public'`
- `backend/src/routes/superAdmin.js` — back-office endpoints (tenants CRUD, users CRUD, password reset, tenant provisioning)
- `backend/scripts/migrate-to-multi-tenant.js` — one-time migration (Section 6)
- Tests: `backend/tests/auth.test.js`, `backend/tests/tenantScope.test.js`, `backend/tests/crossTenantLeak.test.js`, `backend/tests/migration.test.js`

### Modified files
- `backend/src/models/Tenant.js` — rewritten to match new `public.tenants` schema (UUID PK, `schema_name`, `currency`, `timezone`, `status`)
- `backend/src/routes/auth.js` — replace stub login with real email/password flow, add select-tenant
- `backend/src/index.js` — wire up `authMiddleware` and `tenantScopeMiddleware` on `/api/*` routes (except `/api/auth/login`, `/api/auth/select-tenant`, `/api/health`); mount `superAdminRouter` at `/api/admin` guarded by super-admin check
- All existing `backend/src/routes/*.js` — wrap DB calls in `withTx(req, ...)` helper; no query logic changes

### Migrations going forward
- Add `backend/scripts/sync-all-tenants.js`: iterates `public.tenants`, runs `sequelize.sync({ alter: true, schema })` per tenant schema + once against `public`
- MVP uses Sequelize `sync({ alter })` (matches current pattern in `index.js`); formal migration framework (Umzug) can come later when the schema stabilizes

### Connection handling risk & mitigation

`search_path` is connection-local. If request A sets the path and the connection returns to the pool mid-request, request B could inherit it. Mitigation:
- `tenantScopeMiddleware` always wraps the request in a `sequelize.transaction()`
- `SET LOCAL search_path` is used (scoped to the transaction)
- Route handlers use `withTx(req, t => ...)` to thread the transaction into every Sequelize call
- A linting rule or PR review checklist ensures no raw `Model.method(...)` calls in route handlers without `{ transaction: t }`

---

## 8. Frontend Changes

### New screens
- Real login (email/password, replaces current role-picker stub)
- Tenant picker (shown after login for Super Admin and Multi-Tenant Members)
- Super Admin back-office:
  - `/admin/tenants` — list all tenants
  - `/admin/tenants/new` — provision new tenant (name, business type, currency, timezone, initial Owner credentials)
  - `/admin/users` — list users, toggle super-admin, reset password, add/remove memberships

### Header component
- Tenant switcher dropdown visible for Super Admin and Multi-Tenant Members
- Super Admin also gets "Platform mode" option (routes to back-office with no tenant scope)

### API client
- New `src/api/client.js` — axios instance with JWT auto-attach + 401 → logout redirect
- Existing `src/api/*` modules use the new client

### TanStack Query
- All query keys gain a `tenantId` element: `['employees', tenantId]`, `['shifts', tenantId]`, etc.
- `queryClient.clear()` on tenant switch

### Out of scope for MVP frontend
- Self-serve signup page
- Forgot password UI
- Invitation acceptance pages
- User profile / self-service password change

---

## 9. Testing Strategy

Three layers. All must pass before declaring done.

### Unit tests (jest, backend)
- `authMiddleware`: valid / expired / malformed / missing JWT
- `tenantScopeMiddleware`: correct `search_path`; rejects non-member; allows Super Admin; blocks suspended tenants
- `password.js`: bcrypt round-trip
- `jwt.js`: sign/verify round-trip
- `schemaName.js`: slug generation edge cases (unicode, collisions, unsafe chars)

### Integration tests (the important ones)
- Run migration script against a seeded legacy DB copy → all row counts preserved
- Two test tenants, seeded with distinct employees:
  - User in Tenant A hitting `GET /api/employees` → only Tenant A rows
  - User in Tenant A requesting Tenant B resource by ID → 404 (not 403)
  - Multi-tenant user switches tenants → `/api/employees` reflects the switch
  - Super Admin in platform mode hits tenant-scoped endpoint → explicit error, not empty result
  - Suspended tenant: login/switch rejected
- **Cross-tenant leak regression test:** parameterized over every route; user from Tenant A should never see a row belonging to Tenant B

### End-to-end tests (Playwright, full stack)

Durable `.spec.ts` files living in `e2e/`, running against a dedicated docker-compose test stack. These are the highest-value tests for multi-tenancy because they exercise the full request path (browser → frontend → backend → Postgres) including `search_path` switching and JWT flow.

**Test fixtures:**
- `globalSetup` spins up an isolated test stack with a dedicated test DB
- A Playwright fixture seeds deterministic baseline state via the migration script plus Super Admin provisioning APIs — two tenants ("ShopKiraana LLC" with legacy data, "Test Cafe" empty) plus known users
- Each test starts from the same baseline; tests that mutate state run sequentially (`test.describe.serial`)

**Coverage:**
- Auth flow: single-tenant login → dashboard, multi-tenant login → tenant picker → dashboard, super-admin login → all-tenants view, wrong password, unknown email
- ShopKiraana data preservation: log in as ShopKiraana owner, navigate to Employees / Shifts / Purchases / Invoice History, assert expected row counts and specific seeded records render
- Super Admin provisioning: create tenant via `/admin/tenants`, create user via `/admin/users`, assign membership, new owner can log in and sees empty tenant
- Cross-tenant UI isolation: two owners (A and B) each create an employee with a distinct name in their own tenant; assert the other's UI never shows the counterpart's record even after a hard refresh
- Tenant switcher: Super Admin switches between two tenants mid-session, query cache clears, data visible matches the active tenant
- Suspended tenant: super admin suspends a tenant; its owner can no longer log in; UI shows the right error
- In-tenant roles/privileges unchanged: existing role/privilege workflow still functions (regression guard on the unchanged subsystem)

### Agent-driven exploratory run (Playwright MCP, final gate)
After the full suite passes, one documented agent-driven run using the Playwright MCP server to exercise the app interactively — clicking through the same paths a real user would, observing failures the deterministic suite wouldn't catch (visual regressions, race conditions, confusing empty states). Not a CI test; a pre-release exploratory pass.

### Manual smoke test
Covered by the Playwright E2E suite — no separate manual pass required. If Playwright is red, release is blocked.

### Out of scope for MVP testing
- Load / performance testing
- Penetration testing (worth doing before first paying customer)
- Visual regression testing (Playwright screenshots as snapshots — defer)

---

## 10. Rollout Sequence

1. Ship backend code (models, middleware, routes) behind an env flag `MULTI_TENANT_ENABLED=false` — new code deployed but not active
2. Run migration script in dev, verify
3. Run migration script in staging, full smoke test
4. Run migration script in production (during maintenance window)
5. Flip `MULTI_TENANT_ENABLED=true`, deploy frontend with new login
6. Verify Super Admin and ShopKiraana Owner login; verify existing data visible
7. Create a second test tenant to confirm isolation in prod

---

## 11. Open Items for the Implementation Plan

- Exact list of domain tables to move (cross-check against `backend/src/models/index.js` — the list in this doc is from code read at brainstorm time; the plan should re-verify)
- Whether `withTx` helper will use `AsyncLocalStorage` (implicit threading) or explicit parameter passing (the plan picks based on how invasive explicit threading turns out to be)
- Whether to use Sequelize hooks to inject the transaction automatically — nice if clean, skip if fragile
- Frontend routing library specifics (the app already uses something — plan confirms and works within it)
