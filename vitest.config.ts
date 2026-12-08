import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    projects: [
      // The app's logic, with a stand-in for the browser's localStorage and window.
      { test: { name: 'app', include: ['src/**/*.test.ts'], setupFiles: ['src/test/setup.ts'] } },
      // The database rules, run against real Postgres in memory (PGlite). Plain Node: a fake
      // `window` would make PGlite think it's in a browser.
      { test: { name: 'database', include: ['supabase/tests/**/*.test.ts'], environment: 'node', testTimeout: 30_000, hookTimeout: 60_000 } },
    ],
  },
})
