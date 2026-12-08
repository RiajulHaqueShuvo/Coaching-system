import { defineConfig, devices } from '@playwright/test'

// Node's `process`, declared here so the app's tsconfig needs no Node types.
declare const process: { env: Record<string, string | undefined> }

// Tests run against a production build (mode "e2e"), so they check what users actually get.
// That build only adds the test hooks: the store reader, the crash-test page and the missing-translation list.
const PORT = 4180
const isCI = Boolean(process.env.CI)

/**
 * End-to-end tests for the money-critical flows. The e2e build exposes the store to the tests
 * (see store.ts) so totals are checked exactly.
 * Locally they reuse the installed Edge; CI installs Playwright's own Chromium.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 30_000,
  workers: isCI ? 2 : 4,
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], channel: isCI ? undefined : 'msedge' }, testIgnore: /mobile.spec.ts/ },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: isCI ? undefined : 'msedge' }, testMatch: /mobile\.spec\.ts/ },
  ],
  webServer: {
    command: `npx vite build --mode e2e --outDir dist-e2e --emptyOutDir --logLevel warn && npx vite preview --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // Always rebuild, so a test never runs against an old build.
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
