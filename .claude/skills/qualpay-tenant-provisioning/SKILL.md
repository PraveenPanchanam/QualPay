---
name: qualpay-tenant-provisioning
description: Guided workflow for provisioning new tenants in QualPay's multi-tenant system. Use this skill when the user wants to create a new tenant, onboard a business, set up a new client, configure tenant modules, or manage tenant settings. Also triggers on "add a tenant", "new business setup", "provision tenant", "onboard customer", or when modifying tenant operating hours, departments, or module visibility via the super admin API.
---

# QualPay Tenant Provisioning

Walk through the complete lifecycle of provisioning a new tenant in QualPay — from creating the PostgreSQL schema to configuring module visibility. This skill covers both the API-driven approach (for scripting/automation) and the UI-driven approach (via the TenantOnboardingWizard).

## When to use

- Creating a new tenant for a business
- Configuring an existing tenant's modules, operating hours, or departments
- Automating tenant provisioning via API calls
- Debugging tenant creation failures

## Architecture context

Each tenant gets:
- A dedicated PostgreSQL schema (e.g., `tenant_acme_cafe`)
- Domain tables synced in FK-dependency order from `TENANT_SCOPED_MODELS`
- Niche-driven defaults for operating hours and departments
- Optional initial owner user + membership
- Optional `moduleConfig` for module/feature visibility

The public schema holds only `User`, `Tenant`, `TenantMembership`.

## Workflow A: Via API (scripting / automation)

### 1. Authenticate as super admin

```bash
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"<super-admin-email>","password":"<password>"}' \
  | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")
```

### 2. Create the tenant

```bash
curl -s -X POST http://localhost:3001/api/admin/tenants \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "Acme Cafe",
    "businessType": "cafe",
    "currency": "USD",
    "timezone": "America/New_York",
    "ownerEmail": "owner@acmecafe.com",
    "ownerPassword": "SecurePassword123!",
    "ownerFullName": "Cafe Owner"
  }'
```

This single call:
- Creates the tenant registry row (public.tenants)
- Creates the PostgreSQL schema (`tenant_acme_cafe`)
- Syncs all domain tables in topological order
- Seeds niche-driven operating hours and departments
- Creates the owner user + membership (if owner fields provided)
- Auto-seeds current-week shifts from templates

### 3. Configure module visibility (optional)

```bash
curl -s -X PUT "http://localhost:3001/api/admin/tenants/<tenant-id>" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{
    "moduleConfig": {
      "modules": {"time": true, "inventory": false, "settings": true},
      "features": {"whatif": false, "payimpact": false}
    }
  }'
```

`null` moduleConfig = all modules/features enabled (default).

### 4. Verify

```bash
curl -s http://localhost:3001/api/admin/tenants \
  -H "Authorization: Bearer $TOKEN" | python3 -m json.tool
```

## Workflow B: Via UI (TenantOnboardingWizard)

Guide the super admin through:

1. Login as super admin at the app URL
2. Pick any tenant (or stay in Platform Mode)
3. Navigate: Platform Admin module -> Tenants sidebar
4. Click **"+ Onboard New Tenant"**
5. **Step 1 — Basics**: name, niche (pre-fills hours + departments), currency, timezone
6. **Step 2 — Operating Hours**: review/edit per-day schedule
7. **Step 3 — Departments**: review/edit department list
8. **Step 4 — Owner**: toggle "Create an initial owner", fill email/name/password
9. **Step 5 — Review & Create**: submit
10. After creation, click **"Modules"** button on the tenant row to toggle module/feature visibility

## Key files

| Purpose | File |
|---|---|
| Schema provisioning | `backend/src/tenantSchema.js` |
| Super admin API | `backend/src/routes/superAdmin.js` |
| Niche defaults (hours) | `backend/src/constants/nicheOperatingHours.js` |
| Niche defaults (depts) | `backend/src/constants/nicheDepartments.js` |
| Shift seeding | `backend/src/utils/shiftSeeder.js` |
| Wizard UI | `frontend/src/components/admin/TenantOnboardingWizard.jsx` |
| Tenants list + module config | `frontend/src/components/admin/TenantsList.jsx` |
| Tenant model | `backend/src/models/Tenant.js` |

## Common issues

- **"relation does not exist"** on tenant creation: `TENANT_SCOPED_MODELS` order in `models/index.js` is wrong. Check FK dependency graph.
- **Schema name collision**: the API auto-deduplicates by appending a timestamp suffix. Check `routes/superAdmin.js`.
- **Owner can't log in**: verify the membership was created in `public.tenant_memberships` and the tenant status is `active`.
- **Modules not hiding**: verify `moduleConfig` is set on the tenant row AND the frontend was rebuilt/reloaded to pick up the new login response.

## Migration for existing deployments

```bash
cd backend
npm run migrate:tenant-module-config    # adds module_config column to public.tenants
npm run migrate:purchase-item-metadata  # adds OCR columns to purchase_items (per-tenant)
```
