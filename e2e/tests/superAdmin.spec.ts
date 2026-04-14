import { test, expect } from '@playwright/test';
import {
  USERS,
  TEST_CAFE_TENANT_NAME,
  uiLogin,
  pickTenant,
  clickModule,
  clickSidebar,
  expectOnAppHome,
} from '../fixtures/auth';

/**
 * Task 34 — Super admin provisioning through the UI.
 *
 * Exercises the Platform module screens that only super admins see:
 *   - Platform → Tenants: create a new tenant "Bistro <ts>" and assert it
 *     appears in the table.
 *   - Platform → Users: create a new user and assert it appears in the table.
 *
 * A unique suffix is appended to names so the test is rerunnable against a
 * kept-alive stack (E2E_KEEP_STACK=1).
 */
test.describe('Super admin provisioning', () => {
  test('super admin creates a tenant via the Platform UI', async ({ page }) => {
    const unique = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const tenantName = `Bistro ${unique}`;
    const ownerEmail = `bistro-${unique}@example.local`;
    const ownerPassword = 'ChangeMeBistro123!';

    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    // Super admin lands on the tenant picker. Pick Test Cafe just to satisfy
    // the task's "clicks Test Cafe in tenant picker" step, then switch to
    // Platform mode via the sidebar module tab. The Platform module is only
    // visible to super admins, which is what we're testing.
    await pickTenant(page, TEST_CAFE_TENANT_NAME);
    await expectOnAppHome(page);

    await clickModule(page, 'Platform Admin');
    await clickSidebar(page, 'Tenants');

    // Fill out the create-tenant form
    await expect(page.getByRole('heading', { name: /^tenants$/i })).toBeVisible();
    await page.locator('form input').nth(0).fill(tenantName); // Name *
    // Seed an initial owner so the tenant is end-to-end usable
    const emailInputs = page.locator('form input[type="email"]');
    await emailInputs.first().fill(ownerEmail);
    await page.locator('form input[type="password"]').first().fill(ownerPassword);

    await page.getByRole('button', { name: /^create tenant$/i }).click();

    // Success banner + row in the table
    await expect(page.getByText(new RegExp(`created tenant.*${escapeRegex(tenantName)}`, 'i'))).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('cell', { name: tenantName, exact: true })).toBeVisible();
  });

  test('super admin creates a user via the Platform UI', async ({ page }) => {
    const unique = `${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const email = `e2euser-${unique}@example.local`;
    const fullName = `E2E User ${unique}`;
    const password = 'ChangeMeE2E123!';

    await uiLogin(page, USERS.superAdmin.email, USERS.superAdmin.password);
    await pickTenant(page, TEST_CAFE_TENANT_NAME);
    await expectOnAppHome(page);

    await clickModule(page, 'Platform Admin');
    await clickSidebar(page, 'Users');

    await expect(page.getByRole('heading', { name: /^users$/i })).toBeVisible();

    // The UsersList form structure may vary; we fill by type/placeholder and
    // fall back to ordinal position if necessary.
    const emailInput = page.locator('form input[type="email"]').first();
    await emailInput.fill(email);
    const passwordInput = page.locator('form input[type="password"]').first();
    await passwordInput.fill(password);
    // Full name input is the first text input in the form (or labelled)
    const textInputs = page.locator('form input:not([type="email"]):not([type="password"]):not([type="checkbox"])');
    if (await textInputs.count() > 0) {
      await textInputs.first().fill(fullName);
    }

    await page.getByRole('button', { name: /create user/i }).click();

    // The user should appear in the table. Scope to a table cell specifically —
    // without this, strict mode finds both the cell AND the "Created user ..."
    // success banner and fails.
    await expect(
      page.getByRole('cell', { name: new RegExp(escapeRegex(email)) })
    ).toBeVisible({ timeout: 15_000 });
  });
});

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
