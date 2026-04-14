import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';

/**
 * Central credentials fixture. All values come from env so a CI run can
 * override (or match) the values seeded by the migration inside backend-test.
 *
 * The defaults match the known-good dev credentials that
 * `scripts/migrate-to-multi-tenant.js` seeds.
 */
export const USERS = {
  superAdmin: {
    email: process.env.E2E_SUPER_ADMIN_EMAIL || 'superadmin@qualsharp.local',
    password: process.env.E2E_SUPER_ADMIN_PASSWORD || 'ChangeMeSuper123!',
    fullName: 'Super Admin',
  },
  shopKiraanaOwner: {
    email: process.env.E2E_SHOPKIRAANA_OWNER_EMAIL || 'owner@shopkiraana.local',
    password: process.env.E2E_SHOPKIRAANA_OWNER_PASSWORD || 'ChangeMeOwner123!',
    fullName: 'ShopKiraana Owner',
    tenantName: 'ShopKiraana LLC',
  },
  testCafeOwner: {
    email: process.env.E2E_TEST_CAFE_OWNER_EMAIL || 'owner@testcafe.local',
    password: process.env.E2E_TEST_CAFE_OWNER_PASSWORD || 'ChangeMeCafe123!',
    fullName: 'Test Cafe Owner',
    tenantName: 'Test Cafe',
  },
} as const;

export const TEST_CAFE_TENANT_NAME = USERS.testCafeOwner.tenantName;
export const SHOPKIRAANA_TENANT_NAME = USERS.shopKiraanaOwner.tenantName;

/**
 * Submit the login form. Does NOT decide what comes next — callers are free
 * to assert whether the tenant picker / sidebar / error banner is displayed.
 *
 * Selector choice: the LoginScreen doesn't use <label htmlFor>, so we rely on
 * autoComplete attributes (`email` / `current-password`) which are stable and
 * unique. The "Sign In" button is the only submit in the document when the
 * login screen is mounted.
 */
export async function fillLogin(page: Page, email: string, password: string): Promise<void> {
  const emailInput = page.locator('input[autocomplete="email"]');
  const passwordInput = page.locator('input[autocomplete="current-password"]');
  await expect(emailInput).toBeVisible();
  await expect(passwordInput).toBeVisible();
  await emailInput.fill(email);
  await passwordInput.fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

/**
 * Navigate to the frontend and fill in the login form. Does NOT pick a
 * tenant — after this call you may be on:
 *   - the main app (single-tenant user)
 *   - the tenant picker (super admin or multi-tenant user)
 *   - still on login (wrong credentials)
 *
 * Use pickTenant() / expectLoginError() / expectOnAppHome() as a follow-up.
 */
export async function uiLogin(
  page: Page,
  email: string,
  password: string
): Promise<void> {
  await page.goto('/');
  await fillLogin(page, email, password);
}

/**
 * Click the tenant with the given name on the TenantPicker screen.
 * Tenant names are rendered as the button's first <div>. We use getByRole so a
 * partial match is fine if the button contains extra text (e.g., schema name).
 *
 * Note: the picker heading is rendered as a styled <div> rather than an
 * <h*> element, so we match by visible text rather than by role.
 */
export async function pickTenant(page: Page, tenantName: string): Promise<void> {
  await expect(page.getByText(/choose a tenant/i)).toBeVisible();
  await page.getByRole('button', { name: new RegExp(escapeRegex(tenantName), 'i') }).click();
}

export async function uiLogout(page: Page): Promise<void> {
  // Prefer the sidebar "Sign Out" button; fall back to top-bar "Logout".
  const sidebarBtn = page.getByRole('button', { name: /^sign out$/i });
  if (await sidebarBtn.isVisible().catch(() => false)) {
    await sidebarBtn.click();
    return;
  }
  const topBtn = page.getByRole('button', { name: /^logout$/i });
  if (await topBtn.isVisible().catch(() => false)) {
    await topBtn.click();
  }
}

/**
 * Convenience: assert that we're looking at the main application layout
 * (sidebar brand visible). This rules out both the login screen and the
 * tenant picker.
 */
export async function expectOnAppHome(page: Page): Promise<void> {
  await expect(page.locator('.sidebar-brand').getByRole('heading', { name: 'QualPay' })).toBeVisible({
    timeout: 15_000,
  });
}

export async function expectOnTenantPicker(page: Page): Promise<void> {
  // TenantPicker's heading is a styled <div>, not an <h*>. Match by text.
  await expect(page.getByText(/choose a tenant/i)).toBeVisible();
}

export async function expectLoginError(page: Page): Promise<void> {
  await expect(page.getByRole('alert')).toBeVisible();
}

/**
 * Click a sidebar nav item by its visible label.
 * Sidebar items are plain <div>s, so we use getByText scoped to `.sidebar-nav`.
 */
export async function clickSidebar(page: Page, label: string): Promise<void> {
  const sidebar = page.locator('.sidebar-nav');
  await expect(sidebar).toBeVisible();
  await sidebar.getByText(label, { exact: true }).first().click();
}

/**
 * Click a top-level module tab (icon-only tabs in the module switcher).
 * Modules are identified by their title tooltip ("Platform Admin" etc.).
 */
export async function clickModule(page: Page, moduleLabel: string): Promise<void> {
  const tabs = page.locator('.module-tab');
  await expect(tabs.first()).toBeVisible();
  await page.locator(`.module-tab[title="${moduleLabel}"]`).click();
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
