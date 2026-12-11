import { defineConfig, devices } from '@playwright/test'
import 'dotenv/config'

/**
 * E2E against a running site on :3000 (pnpm dev locally, pnpm start after pnpm build in CI).
 * The DB must be migrated and seeded (pnpm migrate && pnpm seed); CRON_SECRET must be set.
 * Projects: desktop Chrome plus two phones (issue #44). WebKit (iPhone) runs in CI, where
 * `playwright install` fetches it; locally set PW_WEBKIT=1 if WebKit is installed.
 */
const webkit = !!process.env.CI || process.env.PW_WEBKIT === '1'

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // Tests share one database and the seeded inventory.
  workers: 1,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'off',
    actionTimeout: 20_000,
    navigationTimeout: 60_000,
  },
  projects: [
    { name: 'desktop-chrome', use: { ...devices['Desktop Chrome'] } },
    { name: 'android-chrome', use: { ...devices['Pixel 7'] }, testIgnore: /admin\.e2e/ },
    ...(webkit ? [{ name: 'iphone-safari', use: { ...devices['iPhone 13'] }, testIgnore: /admin\.e2e/ }] : []),
  ],
  webServer: {
    command: process.env.CI ? 'pnpm start' : 'pnpm dev',
    reuseExistingServer: !process.env.CI,
    url: 'http://localhost:3000',
    timeout: 180_000,
  },
})
