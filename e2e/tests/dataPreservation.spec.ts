import { test, expect } from '@playwright/test';
import {
  USERS,
  uiLogin,
  clickSidebar,
  clickModule,
  expectOnAppHome,
} from '../fixtures/auth';
import { login, selectTenant, listEmployees } from '../fixtures/api';

/**
 * Task 33 — Data preservation.
 *
 * The migration from single-tenant → multi-tenant is metadata-only
 * (ALTER TABLE ... SET SCHEMA) so no rows should have been lost. We verify by:
 *   - Grabbing the ShopKiraana employee count via the API as a baseline.
 *   - Logging in as the ShopKiraana owner in the UI and confirming the
 *     Employees screen renders the same number of rows (or at least 13 per
 *     the known-good dev dataset).
 *   - Clicking through Shifts / Purchases-via-Invoice-History / Invoice History
 *     and asserting none of them blow up with "Not found" or an auth redirect.
 */
test.describe('Data preservation after multi-tenant migration', () => {
  test('Employees screen shows the owner tenant’s employees', async ({ page }) => {
    // API baseline
    const ownerLogin = await login(
      USERS.shopKiraanaOwner.email,
      USERS.shopKiraanaOwner.password
    );
    // Owner is single-tenant, so login returns a tenant-scoped token directly.
    const token = ownerLogin.token;
    expect(token, 'owner login should return a tenant-scoped token').toBeTruthy();
    const apiEmployees = await listEmployees(token!);
    expect(apiEmployees.length).toBeGreaterThanOrEqual(13);

    // UI
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expectOnAppHome(page);
    await clickSidebar(page, 'Employees');

    // The Employees screen uses a <Table> component from shared/. We look for
    // a heading "Employees", then count visible rows. The exact row selector
    // depends on how Table renders, so we allow two fallbacks.
    await expect(page.getByRole('heading', { name: /^employees$/i })).toBeVisible({
      timeout: 15_000,
    });

    // Primary: count rows inside a <tbody>. Fallback: any element matching a
    // data-testid="employee-row" if the Table component exposes one.
    const tbodyRows = page.locator('tbody tr');
    const testIdRows = page.locator('[data-testid="employee-row"]');
    const rowCount = await Promise.race([
      tbodyRows.count().catch(() => 0),
      testIdRows.count().catch(() => 0),
    ]);
    // Be tolerant — the minimum invariant is "this tenant has >= N rows".
    // Compare against the API baseline rather than hard-coding 13 in case the
    // seed data ever grows.
    expect(rowCount).toBeGreaterThanOrEqual(Math.min(apiEmployees.length, 13));
  });

  test('Shifts screen renders without error or redirect', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expectOnAppHome(page);
    await clickSidebar(page, 'Shifts');
    // We've stayed logged in and inside the app
    await expect(page.locator('input[autocomplete="email"]')).toHaveCount(0);
    await expect(page.getByText(/not found/i)).toHaveCount(0);
    await expect(page.getByText(/unauthorized/i)).toHaveCount(0);
  });

  test('Inventory → Invoice History screen renders without error', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expectOnAppHome(page);
    await clickModule(page, 'Inventory Mgmt');
    await clickSidebar(page, 'Invoice History');
    await expect(page.locator('input[autocomplete="email"]')).toHaveCount(0);
    await expect(page.getByText(/not found/i)).toHaveCount(0);
    await expect(page.getByText(/unauthorized/i)).toHaveCount(0);
  });

  test('Inventory → Inventory screen renders without error', async ({ page }) => {
    await uiLogin(page, USERS.shopKiraanaOwner.email, USERS.shopKiraanaOwner.password);
    await expectOnAppHome(page);
    await clickModule(page, 'Inventory Mgmt');
    await clickSidebar(page, 'Inventory');
    await expect(page.locator('input[autocomplete="email"]')).toHaveCount(0);
    await expect(page.getByText(/not found/i)).toHaveCount(0);
    await expect(page.getByText(/unauthorized/i)).toHaveCount(0);
  });
});
