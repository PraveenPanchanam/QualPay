import { test, expect, type Page, type ConsoleMessage } from '@playwright/test';
import {
  USERS,
  uiLogin,
  clickSidebar,
  clickModule,
  expectOnAppHome,
} from '../fixtures/auth';

/**
 * Task 36 — Regression across all admin/manager screens for a single tenant.
 *
 * For each sidebar feature accessible to a tenant owner, we:
 *   - Click the feature.
 *   - Assert no "Not found" text.
 *   - Assert we weren't redirected to the login screen (no visible email input).
 *   - Assert no fatal console errors after ignoring known-noisy messages
 *     (favicon 404s, source-map warnings, service worker registration
 *     warnings, PWA prompt noise).
 */

interface FeatureSpec {
  module: 'Time Management' | 'Inventory Mgmt' | 'Settings';
  label: string;
}

// List mirrors MODULES in frontend/src/App.jsx (excluding Platform Admin,
// which is super-admin only and is covered by superAdmin.spec.ts).
const FEATURES: FeatureSpec[] = [
  { module: 'Time Management', label: 'Dashboard' },
  { module: 'Time Management', label: 'Employees' },
  { module: 'Time Management', label: 'Shifts' },
  { module: 'Time Management', label: 'Hours (PT)' },
  { module: 'Time Management', label: 'Payroll' },
  { module: 'Time Management', label: 'Pay Impact' },
  { module: 'Time Management', label: 'What-If' },
  { module: 'Time Management', label: 'Leave Mgmt' },
  { module: 'Time Management', label: 'Reports' },
  { module: 'Inventory Mgmt', label: 'Inventory' },
  { module: 'Inventory Mgmt', label: 'Invoice History' },
  { module: 'Inventory Mgmt', label: 'Cost Analytics' },
  { module: 'Inventory Mgmt', label: 'Settings' },
  { module: 'Settings', label: 'Settings' },
];

// Console filter — ignore known-noisy non-fatal messages so a flake like a
// missing favicon doesn't take down the whole regression suite.
const CONSOLE_IGNORE = [
  /favicon/i,
  /sourcemap/i,
  /source map/i,
  /service-worker/i,
  /workbox/i,
  /manifest.*icon/i,
  /Download the React DevTools/i,
];

function installConsoleCapture(page: Page): () => string[] {
  const fatal: string[] = [];
  const onMsg = (msg: ConsoleMessage) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (CONSOLE_IGNORE.some((rx) => rx.test(text))) return;
    fatal.push(text);
  };
  page.on('console', onMsg);
  return () => {
    page.off('console', onMsg);
    return fatal;
  };
}

test.describe('Regression — existing tenant-owner screens', () => {
  for (const feat of FEATURES) {
    test(`${feat.module} → ${feat.label}`, async ({ page }) => {
      const getErrors = installConsoleCapture(page);

      await uiLogin(
        page,
        USERS.shopKiraanaOwner.email,
        USERS.shopKiraanaOwner.password
      );
      await expectOnAppHome(page);

      // Switch module tab if the test doesn't live in the default one.
      await clickModule(page, feat.module);
      await clickSidebar(page, feat.label);

      // Not redirected to login
      await expect(page.locator('input[autocomplete="email"]')).toHaveCount(0);
      // No hard error markers
      await expect(page.getByText(/^not found$/i)).toHaveCount(0);
      await expect(page.getByText(/^unauthorized$/i)).toHaveCount(0);

      // Give any async renders a beat to emit their console errors
      await page.waitForTimeout(500);
      const errs = getErrors();
      expect(errs, `unexpected console errors on ${feat.module} → ${feat.label}`).toEqual([]);
    });
  }
});
