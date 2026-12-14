import { defineConfig, devices } from '@playwright/test'

/**
 * E2E tests run against the production build (vite preview) under the same
 * base path as GitHub Pages. `?silent=1` makes speech use the timer provider so
 * tests are deterministic on machines without TTS voices.
 */
const PORT = 4173
const BASE = '/IT-English-Immersion-Studio/'

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORT}${BASE}`,
    trace: 'retain-on-failure',
    permissions: [],
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'] }, testMatch: /responsive\.spec\.ts/ },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}${BASE}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
})
