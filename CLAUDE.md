# QualPay — Architecture Map

Multi-tenant SaaS for employee time tracking, shift management, payroll, and expense/inventory tracking. This file is the source of truth for architecture; it is auto-loaded into every Claude Code session. Update it whenever the shape of the system changes.

## Stack

**Backend** — Node.js + Express 4, Sequelize 6 ORM, PostgreSQL 14+ (schema-per-tenant), JWT auth (`jsonwebtoken`), bcrypt, Jest + Supertest for tests, Anthropic SDK for receipt OCR, Multer for uploads.

**Frontend** — React 18 + Vite 5, plain JavaScript (no TypeScript), CSS custom properties for theming, Recharts for charts, `vite-plugin-pwa` + Workbox for offline. **No routing library.**

**Deploy** — Dockerfile per service. `docker-compose.yml` for local dev; `docker-compose.test.yml` for e2e. Nginx fronts the built frontend and proxies `/api/*` to the backend container.

## Environment & first run

Required env vars (consumed by `docker-compose.yml`, passed into the backend container):

- `ANTHROPIC_API_KEY` — used by `backend/src/utils/scanReceipt.js` for receipt OCR. Missing key = silent OCR failure.
- `JWT_SECRET` — signs auth + preAuth tokens. Falls back to `dev-secret-change-me` locally; **must** be overridden in prod.

No `.env.example` exists yet; compose hardcodes dev Postgres creds (`qualpay` / `qualpay123`).

Ports when running via `docker-compose up`:

| Service | Port | Notes |
|---|---|---|
| frontend (nginx) | `:3030` | serves `dist/`, proxies `/api/*` to backend |
| backend | `:3001` | also what `vite` dev server proxies to locally |
| postgres | `:5432` | user/db/pw = `qualpay` / `qualpay` / `qualpay123` |
| legacy | `:8090` | nginx serving `QualPay-Preview.html` (pre-multi-tenant prototype) |

First tenant is created via the super-admin tenant wizard at `/api/admin/tenants` (see `routes/superAdmin.js`); `seed-data.json` at the repo root is mounted read-only into the backend container and used by bootstrap paths.

## Repo layout

```
backend/
  src/
    index.js                  Entry: mounts routes, boots Sequelize, starts sweepScheduler
    database.js               Sequelize instance
    tenantSchema.js           createTenantSchema / dropTenantSchema (CREATE SCHEMA "<slug>")
    middleware/
      authMiddleware.js       JWT → req.auth = { userId, tenantId, isSuperAdmin }
      tenantScopeMiddleware.js  Opens tx, SET LOCAL search_path, attaches req.tx
    models/index.js           All model imports + associations + TENANT_SCOPED_MODELS
    routes/                   One file per resource; mounted under /api/<name>
    utils/withTx.js           Wrapper that hands req.tx to Sequelize calls
    jobs/sweepScheduler.js    Periodic per-tenant cleanup / gdrive sweep
  tests/                      Jest unit + integration (includes crossTenantLeak.test.js)
frontend/
  src/
    App.jsx                   Navigation state machine (no react-router)
    main.jsx                  Root + ErrorBoundary
    api/client.js             Fetch wrapper, Bearer token, 401 → auth-cleared event
    hooks/useAuth.js          Module-scope store in localStorage
    components/               Flat screen list + admin/ subfolder + shared/ design system
docs/superpowers/
  plans/                      Implementation plans (YYYY-MM-DD-topic.md)
  specs/                      Design docs
e2e/                          Playwright: playwright.config.ts, globalSetup.ts, tests/, fixtures/
```

## Multi-tenancy model (the core invariant)

**Schema-per-tenant.** Every tenant gets a dedicated PostgreSQL schema (e.g. `tenant_shopkiraana_llc`). The `public` schema holds only the three platform tables: `User`, `Tenant`, `TenantMembership`. All domain data (Employee, Shift, Purchase, etc.) lives inside the tenant's schema.

**Per-request isolation** (`backend/src/middleware/tenantScopeMiddleware.js`):

1. After `authMiddleware`, read `req.auth.tenantId` → look up `Tenant`, verify `active` + membership (skipped for super-admins).
2. Open a Sequelize transaction: `tx = await sequelize.transaction()`.
3. Inside the tx: `SET LOCAL search_path TO "<tenant_schema>", public`. `SET LOCAL` auto-reverts at tx end → no connection-pool bleed.
4. Attach `tx` to `req.tx`. Handlers access it via `withTx(req, (tx) => Model.op(..., { transaction: tx }))`.
5. On `res.finish` or `res.close`: commit if `statusCode < 400`, else rollback.

**Super-admin platform mode.** `/api/admin/*` routes are mounted **before** `tenantScopeMiddleware` (`backend/src/index.js:48` vs `:51`). Super-admins may hold a token with `tenantId: null` and operate against the public schema for tenant CRUD. The super-admin router has its own `isSuperAdmin` gate.

**`TENANT_SCOPED_MODELS` order is load-bearing** (`backend/src/models/index.js:67-80`). `createTenantSchema()` syncs the list in order and Sequelize emits inline `REFERENCES`; a child synced before its parent fails with `relation ... does not exist`. The comment above the array lists the dependency graph — respect it.

## Auth

- **Module visibility** is per-tenant, set by super admin. Stored as `moduleConfig` (JSONB) on the `Tenant` model in the public schema. Shape: `{ modules: { time: true, inventory: false, ... }, features: { dashboard: true, hours: false, ... } }`. `null` = all enabled (backwards compatible). Frontend reads it from the tenant object returned at login and filters MODULES/features in `App.jsx` via `isModuleEnabled()` / `isFeatureEnabled()`. Super admin toggles it from Platform → Tenants → "Modules" button.

- JWT signed with `jsonwebtoken`. Two token types:
  - `auth` (12h) — full access; carries `{ userId, tenantId, isSuperAdmin }`.
  - `preAuth` (5m) — issued when a user has multiple tenants; holds no `tenantId`. Frontend trades it at `/auth/select-tenant` for a full `auth` token.
- `authMiddleware` verifies the token and sets `req.auth`.
- Login response shapes the frontend must handle (`frontend/src/hooks/useAuth.js:110-119`):
  - `{ token, user, tenant }` — single tenant; done.
  - `{ token, user, tenants[] }` — super admin with tenant list; `tenant: null` until switch.
  - `{ preAuthToken, user, tenants[] }` — multi-tenant user; must call `selectTenant(id)`.

## Frontend conventions

- **No routing library.** `App.jsx` holds `activeModule` + `activeNav` state and dispatches via `switch` in `renderContent()`. Modules live in the `MODULES` constant at the top of the file; employees see `EMPLOYEE_NAV` instead.
- **`useAuth` is a module-scope store, not Context.** State lives in a top-level `store` object with a `listeners` Set; every consumer subscribes in a `useEffect` and forces re-render. Persisted to localStorage with keys `qualpay_jwt`, `qualpay_user`, `qualpay_tenant`.
- **Tenant context is implicit in the JWT.** Do not add `X-Tenant-ID` headers — the token is tenant-scoped.
- **Tenant switch does `window.location.reload()` on purpose** — it's the cleanest way to flush per-hook caches (`useEmployees`, `useShifts`, etc.) when `tenantId` changes.
- **401 flow.** `api/client.js` clears the three localStorage keys and dispatches `qualpay:auth-cleared`; `useAuth` listens and syncs its in-memory store so the UI falls back to `LoginScreen`.
- **Design tokens.** Shared palette in `src/components/shared/Colors.js`; CSS variables in `styles.css`. Button variants, StatCard, Card, Badge, Icon, Table, PageHeader, OperatingHoursEditor all live under `shared/`.

## Common commands

```bash
# Backend
cd backend && npm run dev      # node --watch src/index.js
cd backend && npm test         # jest --runInBand, NODE_ENV=test (serial; shared DB)
cd backend && npm run test:watch
cd backend && npm test -- tests/integration/crossTenantLeak.test.js   # single file
cd backend && npm run migrate:multi-tenant   # one-shot: convert legacy single-tenant DB

# Frontend
cd frontend && npm run dev     # vite on :5173, proxies /api to :3001
cd frontend && npm run build   # vite build → dist/
# No lint/format script exists. Don't invent one.

# Full stack
docker-compose up              # backend + postgres + frontend on :3001 / :3030
docker-compose -f docker-compose.test.yml up   # e2e harness (Playwright)

# E2E (Playwright, in e2e/)
cd e2e && npm install
cd e2e && npx playwright test          # all specs
cd e2e && npx playwright test --ui     # interactive mode
```

## Gotchas

- **Never sync tenant-scoped models at boot.** `index.js` only syncs `User`, `Tenant`, `TenantMembership`. Domain models are synced per-tenant by `createTenantSchema()`.
- **Don't reorder `TENANT_SCOPED_MODELS`.** Order is topological; changing it breaks `createTenantSchema()` for every new tenant.
- **Queries outside `req.tx` are tenant-blind.** `SET LOCAL` is scoped to the transaction; any Sequelize call that bypasses `req.tx` runs against the default `search_path` and will either hit the wrong schema or fail. Always thread through `withTx(req, ...)`.
- **Super-admin routes must stay mounted before `tenantScopeMiddleware`.** Moving them after breaks platform mode (no active tenant to scope to).
- **`crossTenantLeak.test.js` is the safety net.** Run it whenever touching tenant isolation, middleware ordering, or the models list.
- **`QualPay-Project-Plan.md` at the repo root is stale** (dated 2026-03-30, claims Supabase backend). Treat it as historical intent only; this file is the current architecture.

## Where to look first

| Question | File |
|---|---|
| How does a request pick up its tenant? | `backend/src/middleware/tenantScopeMiddleware.js` |
| What's in each tenant's schema? | `backend/src/models/index.js` (see `TENANT_SCOPED_MODELS`) |
| How is a new tenant provisioned? | `backend/src/tenantSchema.js` + `backend/src/routes/superAdmin.js` |
| How does the frontend know which tenant is active? | `frontend/src/hooks/useAuth.js` |
| How do API calls get their token? | `frontend/src/api/client.js` |
| Where are screens registered? | `frontend/src/App.jsx` (`MODULES`, `EMPLOYEE_NAV`, `renderContent`) |
| Where do shared components live? | `frontend/src/components/shared/` |
| Where do implementation plans live? | `docs/superpowers/plans/` |

## Maintenance

When you change middleware, the auth flow, the models list/order, tenant isolation, or introduce a new cross-cutting frontend pattern, **update this file in the same change**. Stale architecture docs are actively harmful — this repo already has one (see `QualPay-Project-Plan.md`).
