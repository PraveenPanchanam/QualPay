# QualPay E2E (Playwright)

End-to-end tests that drive the full multi-tenant stack (db, backend, frontend)
through a real browser.

## Layout

```
e2e/
  playwright.config.ts      # Playwright config; baseURL → http://localhost:55174
  globalSetup.ts            # Brings up docker-compose.test.yml, migrates, provisions Test Cafe tenant
  globalTeardown.ts         # Tears the stack down (unless E2E_KEEP_STACK=1)
  fixtures/
    api.ts                  # Raw fetch helpers hitting the test backend directly
    auth.ts                 # Browser login helpers + USERS credentials
  tests/
    auth.spec.ts                        # Task 32
    dataPreservation.spec.ts            # Task 33
    superAdmin.spec.ts                  # Task 34
    crossTenantIsolation.spec.ts        # Task 35
    regressionExistingFeatures.spec.ts  # Task 36
```

## Ports (isolated from dev)

| Service        | Dev  | Test  |
|----------------|------|-------|
| Postgres       | 5432 | 55432 |
| Backend API    | 3001 | 53001 |
| Frontend (web) | 3030 | 55174 |

Both stacks can run simultaneously.

## Common commands

```bash
# Install Playwright + browsers (first-time setup, from repo root)
cd e2e
npm install
npx playwright install --with-deps chromium

# Run everything (stack is managed by globalSetup/globalTeardown)
npm test

# Run a single spec
npx playwright test tests/auth.spec.ts --project=chromium --reporter=list

# Keep the stack up after the run (to inspect state, re-run individual specs)
E2E_KEEP_STACK=1 npm test
npm run stack:down   # manual cleanup once you're done

# Bring the stack up / down manually (useful during debugging)
npm run stack:up
npm run stack:migrate       # if you need to re-run the migration inside backend-test
npm run stack:down
```

## Environment knobs

| Var                              | Default                         | Notes |
|----------------------------------|---------------------------------|-------|
| `E2E_FRONTEND_URL`               | `http://localhost:55174`        | Playwright `baseURL` |
| `E2E_BACKEND_URL`                | `http://localhost:53001`        | Used by `fixtures/api.ts` |
| `E2E_JWT_SECRET`                 | `test-secret-do-not-use-in-prod`| Mirrored to the backend-test container |
| `E2E_SUPER_ADMIN_EMAIL`          | `superadmin@qualsharp.local`    | Seeded by the migration |
| `E2E_SUPER_ADMIN_PASSWORD`       | `ChangeMeSuper123!`             | Seeded by the migration |
| `E2E_SHOPKIRAANA_OWNER_EMAIL`    | `owner@shopkiraana.local`       | Seeded by the migration |
| `E2E_SHOPKIRAANA_OWNER_PASSWORD` | `ChangeMeOwner123!`             | Seeded by the migration |
| `E2E_TEST_CAFE_OWNER_EMAIL`      | `owner@testcafe.local`          | Created by globalSetup via POST /api/admin/tenants |
| `E2E_TEST_CAFE_OWNER_PASSWORD`   | `ChangeMeCafe123!`              | Created by globalSetup |
| `E2E_KEEP_STACK`                 | unset                           | Set to `1` to skip teardown |
| `E2E_SKIP_STACK`                 | unset                           | Set to `1` to skip stack bring-up (assume already running) |

## Seed data expectations

The migration inside `backend-test` relocates the domain tables from `public`
into `tenant_shopkiraana_llc` and seeds the super admin + ShopKiraana owner.
For the test stack we're starting from an empty DB, so the migration is only
safe to run once per fresh stack (it will refuse to run a second time because
`public.tenant_memberships` already exists — that's intentional).
