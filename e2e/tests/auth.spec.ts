import { test, expect } from '@playwright/test';
import {
  USERS,
  SHOPKIRAANA_TENANT_NAME,
  TEST_CAFE_TENANT_NAME,
  uiLogin,
  expectLoginError,
  expectOnAppHome,
  expectOnTenantPicker,
} from '../fixtures/auth';

/**
 * Task 32 — Auth flow tests.
 *
 * Covers four scenarios:
 *   1. Single-tenant owner → lands on the main app (sidebar visible).
 *   2. Super admin → lands on TenantPicker showing both seeded tenants.
 *   3. Wrong password → stays on login with generic "Invalid credentials" alert.
 *   4. Unknown email → same generic error (no enumeration).
 */
test.describe('Auth flow', () => {
  test('single-tenant owner logs in and lands on the main app', async ({ page }) => {
    await uiLogin(
      page,
      USERS.shopKiraanaOwner.email,
      USERS.shopKiraanaOwner.password
    );
    await expectOnAppHome(page);

    // Should NOT be on login screen (no email input)
    await expect(page.locator('input[autocomplete="email"]')).toHaveCount(0);

    // Should NOT be on tenant picker
    await expect(page.getByText(/choose a tenant/i)).toHaveCount(0);

    // Tenant name should appear somewhere on screen — either in the TopBar
    // ("Tenant: ShopKiraana LLC") or in the sidebar footer role slot. We
    // match loosely with a single regex that works against either.
    await expect(page.getByText(new RegExp(SHOPKIRAANA_TENANT_NAME, 'i')).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test('super admin logs in and sees the tenant picker with both tenants', async ({
    page,
  }) => {
    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await expectOnTenantPicker(page);

    // Both seeded tenants should be listed as buttons
    await expect(
      page.getByRole('button', { name: new RegExp(SHOPKIRAANA_TENANT_NAME, 'i') })
    ).toBeVisible();
    await expect(
      page.getByRole('button', { name: new RegExp(TEST_CAFE_TENANT_NAME, 'i') })
    ).toBeVisible();

    // Super admin also has the "Stay in Platform Mode" escape hatch
    await expect(page.getByRole('button', { name: /stay in platform mode/i })).toBeVisible();
  });

  test('wrong password stays on login with a generic error', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, 'definitely-not-the-password');

    // Still on login screen
    await expect(page.locator('input[autocomplete="email"]')).toBeVisible();
    await expectLoginError(page);

    // Generic enumeration-safe message
    await expect(page.getByRole('alert')).toContainText(/invalid credentials/i);

    // Must NOT have progressed to tenant picker or main app
    await expect(page.getByText(/choose a tenant/i)).toHaveCount(0);
  });

  test('unknown email surfaces the same generic error (no enumeration)', async ({
    page,
  }) => {
    await uiLogin(page, 'nobody-at-all@example.invalid', 'whatever-password');
    await expect(page.locator('input[autocomplete="email"]')).toBeVisible();
    await expectLoginError(page);
    await expect(page.getByRole('alert')).toContainText(/invalid credentials/i);
  });
});
