import { defineConfig, devices } from '@playwright/test'

/** Port for the app under test. Set E2E_PORT to run several checkouts side by side. */
const port = Number(process.env.E2E_PORT ?? 5174)

/**
 * Browser tests for the screens. They run against the app with its demo data
 * today; the same tests become the acceptance tests once a real backend is
 * behind `src/data/api`. Each test gets a fresh browser profile, so it always
 * starts from the seed data.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // G-049: Playwright's default (half the CPU cores — 6 on a 12-core laptop) overloads the single Vite dev server,
  // and the longest journeys (7–13 s alone) then pass the 30 s test timeout. Four workers keep a full local run
  // green at about the same wall time. E2E_WORKERS overrides; CI keeps Playwright's default for its runner.
  workers: process.env.E2E_WORKERS ? Number(process.env.E2E_WORKERS) : process.env.CI ? undefined : 4,
  // Locally a full run shares the machine with everything else; 8–11 s journeys still crossed 30 s under load, so
  // local runs get 60 s. CI keeps Playwright's 30 s, so a genuinely slow test still fails there.
  timeout: process.env.CI ? 30_000 : 60_000,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    command: `pnpm exec vite --port ${port} --strictPort`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
})
