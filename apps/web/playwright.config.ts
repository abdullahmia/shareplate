import { defineConfig, devices } from '@playwright/test';

const WEB_URL = process.env.E2E_WEB_URL ?? 'http://localhost:3300';
const API_URL = process.env.E2E_API_URL ?? 'http://localhost:4000/api/v1';

/**
 * End-to-end tests against a running API, web app and Supabase project. The servers are
 * started automatically (or reused if already running); Supabase credentials come from
 * `apps/api/.env`, see `e2e/support/supabase-admin.ts`.
 */
export default defineConfig({
  testDir: './e2e',
  // UC flows share one Supabase project, so run them one at a time
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  outputDir: 'test-results',
  use: {
    baseURL: WEB_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'bun run dev',
      cwd: '../api',
      url: `${API_URL}/health`,
      reuseExistingServer: true,
      timeout: 120_000,
      stdout: 'pipe',
    },
    {
      command: 'bun run dev',
      url: WEB_URL,
      reuseExistingServer: true,
      timeout: 180_000,
    },
  ],
});
