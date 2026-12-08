import { defineConfig, devices } from '@playwright/test'

// Node's `process`, declared here so the app's tsconfig needs no Node types.
declare const process: { env: Record<string, string | undefined> }

// Same port as `npm run dev`: locally the tests reuse a dev server that is already running.
const PORT = 5730
const isCI = Boolean(process.env.CI)

/**
 * End-to-end tests for the money-critical flows. They run against the dev server, which exposes
 * the store to the tests (see store.ts) so totals are checked exactly.
 * Locally they reuse the installed Edge; CI installs Playwright's own Chromium.
 */
export default defineConfig({
  testDir: 'e2e',
  // The dev server compiles pages on first visit, so the first test to open each page is slower.
  timeout: 60_000,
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
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },
})
