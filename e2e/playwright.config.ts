import { defineConfig, devices } from '@playwright/test';
import * as path from 'path';

/**
 * Playwright configuration for the QualPay multi-tenant E2E suite.
 *
 * Baseline assumptions:
 *   - The isolated test stack is brought up by globalSetup and torn down by
 *     globalTeardown (see ./globalSetup.ts / ./globalTeardown.ts).
 *   - Test frontend is served on host port 55174 (nginx from
 *     docker-compose.test.yml).
 *   - Test backend is on host port 53001, and is only used for API setup
 *     helpers — the browser hits /api/* via the frontend's nginx proxy.
 */
const FRONTEND_BASE_URL = process.env.E2E_FRONTEND_URL || 'http://localhost:55174';

export default defineConfig({
  testDir: path.resolve(__dirname, 'tests'),
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: require.resolve('./globalSetup'),
  globalTeardown: require.resolve('./globalTeardown'),
  use: {
    baseURL: FRONTEND_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: true,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
