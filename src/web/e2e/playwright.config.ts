import { defineConfig, devices } from '@playwright/test';

/**
 * E2E journeys run against the REAL stack (Constitution V spirit, XIII letter):
 * PostgreSQL via docker compose + the .NET API (auto-migrate + deterministic seed)
 * + the Angular dev server with its proxy. Traces and screenshots are retained as
 * the browser-rendered evidence required before any "done" claim.
 */
export default defineConfig({
  testDir: '.',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  workers: 1,
  reporter: [['list'], ['html', { outputFolder: './playwright-report', open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4200',
    trace: 'retain-on-failure',
    screenshot: 'on',
  },
  projects: [
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      name: 'mobile-360',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 740 },
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: 'npm start',
    url: 'http://localhost:4200',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
