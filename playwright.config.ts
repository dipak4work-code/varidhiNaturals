import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against an already running server (default http://localhost:3100, e.g. `pnpm build && pnpm start -p 3100`
 * with PAYMENT_PROVIDER=mock and ALLOW_MOCK_PAYMENTS=1). Uses the locally installed Edge, so no browser download.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  globalTeardown: './tests/e2e/global-teardown.ts',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:3100',
    channel: process.env.E2E_CHANNEL ?? 'msedge',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'mobile', use: { ...devices['Pixel 7'], channel: process.env.E2E_CHANNEL ?? 'msedge' } }],
});
