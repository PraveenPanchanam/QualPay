import { test, expect } from '@playwright/test';
import {
  USERS,
  SHOPKIRAANA_TENANT_NAME,
  TEST_CAFE_TENANT_NAME,
  uiLogin,
  pickTenant,
  clickSidebar,
  expectOnAppHome,
} from '../fixtures/auth';
import {
  login,
  selectTenant,
  createEmployee,
  adminListTenants,
} from '../fixtures/api';

/**
 * Task 35 — Cross-tenant UI isolation.
 *
 * We prove that the browser-facing app does not leak data across tenants:
 *   - In beforeAll, use the API to seed ALICE-<ts> into ShopKiraana and
 *     BOB-<ts> into Test Cafe.
 *   - UI login as ShopKiraana owner → Employees → ALICE visible, BOB absent.
 *   - UI login as Test Cafe owner → Employees → BOB visible, ALICE absent.
 *   - Super admin → pick ShopKiraana → ALICE visible, BOB absent.
 *   - Super admin → switch via TenantSwitcher → Test Cafe → BOB visible.
 *
 * Marked .serial so super-admin switching interferes with nothing.
 */
test.describe.serial('Cross-tenant UI isolation', () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const aliceName = `ALICE-${suffix}`;
  const bobName = `BOB-${suffix}`;

  test.beforeAll(async () => {
    // Seed ALICE into ShopKiraana (owner is single-tenant, login yields token)
    const skOwnerLogin = await login(
      USERS.shopKiraanaOwner.email,
      USERS.shopKiraanaOwner.password
    );
    if (!skOwnerLogin.token) {
      throw new Error('ShopKiraana owner login did not yield a tenant-scoped token');
    }
    await createEmployee(skOwnerLogin.token, { name: aliceName });

    // Seed BOB into Test Cafe. The Test Cafe owner is also single-tenant.
    const tcOwnerLogin = await login(
      USERS.testCafeOwner.email,
      USERS.testCafeOwner.password
    );
    if (!tcOwnerLogin.token) {
      throw new Error('Test Cafe owner login did not yield a tenant-scoped token');
    }
    await createEmployee(tcOwnerLogin.token, { name: bobName });

    // Sanity check: the super admin can see both tenants
    const superLogin = await login(USERS.superAdmin.email, USERS.superAdmin.password);
    if (!superLogin.token) throw new Error('Super admin login missing token');
    const tenants = await adminListTenants(superLogin.token);
    const names = tenants.map((t) => t.name);
    expect(names).toContain(SHOPKIRAANA_TENANT_NAME);
    expect(names).toContain(TEST_CAFE_TENANT_NAME);
  });

  test('ShopKiraana owner sees ALICE but not BOB', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expectOnAppHome(page);
    await clickSidebar(page, 'Employees');
    await expect(page.getByText(aliceName, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(bobName, { exact: false })).toHaveCount(0);
  });

  test('Test Cafe owner sees BOB but not ALICE', async ({ page }) => {
    await uiLogin(page, USERS.testCafeOwner.email, USERS.testCafeOwner.password);
    await expectOnAppHome(page);
    await clickSidebar(page, 'Employees');
    await expect(page.getByText(bobName, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(aliceName, { exact: false })).toHaveCount(0);
  });

  test('Super admin picks ShopKiraana and sees only ALICE', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await pickTenant(page, SHOPKIRAANA_TENANT_NAME);
    await expectOnAppHome(page);
    await clickSidebar(page, 'Employees');
    await expect(page.getByText(aliceName, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(bobName, { exact: false })).toHaveCount(0);
  });

  test('Super admin switches to Test Cafe and sees only BOB', async ({ page }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await pickTenant(page, SHOPKIRAANA_TENANT_NAME);
    await expectOnAppHome(page);

    // Switch tenants via the header TenantSwitcher <select>. The switcher
    // forces a hard reload, so we await that before continuing.
    const tenantSelect = page.locator('select').first();
    await expect(tenantSelect).toBeVisible();
    await Promise.all([
      page.waitForLoadState('load'),
      tenantSelect.selectOption({ label: TEST_CAFE_TENANT_NAME }),
    ]);

    // After reload we should still be authed. Navigate to Employees.
    await expectOnAppHome(page);
    await clickSidebar(page, 'Employees');
    await expect(page.getByText(bobName, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(aliceName, { exact: false })).toHaveCount(0);
  });
});
