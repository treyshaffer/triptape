import { defineConfig, devices } from '@playwright/test';

/**
 * Browser smoke layer for the demo flows. Deliberately small and fast — the
 * jsdom suite under src/components/__tests__ owns the detail; this only answers
 * "does the real app, in a real browser, still do the three things we demo".
 *
 * Kept out of `npm test` (vitest) — run it with `npm run test:e2e`.
 */
export default defineConfig({
  testDir: './e2e',
  // *.e2e.ts, not *.spec.ts: vitest's default include globs `**/*.spec.ts`, and
  // these must never be picked up by the jsdom suite (or vice versa). This keeps
  // the two runners apart without touching the shared vite.config.ts.
  testMatch: /.*\.e2e\.ts$/,
  fullyParallel: true,
  workers: 2,
  timeout: 10_000,
  expect: { timeout: 4_000 },
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://localhost:5178',
    headless: true,
    trace: 'off',
    video: 'off',
    screenshot: 'off',
    // The Spotify embed is a cross-origin iframe that renders blank under
    // automation, and Chrome defers media in background tabs — so nothing here
    // asserts on embed contents or on audio actually playing. Blocking the
    // request outright also keeps the run fast and offline-safe.
    serviceWorkers: 'block',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npx vite --port 5178 --strictPort',
    url: 'http://localhost:5178',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
