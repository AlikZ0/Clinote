/**
 * Rehearses the demonstration (docs/demo.md) against the server that
 * `pnpm demo` starts. Separate from the main suite, which runs the bundle that
 * customers get.
 */
import { defineConfig, devices } from '@playwright/test'

const PORT = 4010

export default defineConfig({
  testDir: './demo',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    locale: 'ru-RU',
    timezoneId: 'Asia/Yerevan',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH || undefined },
  },
  webServer: {
    command: 'pnpm --filter @clinote/api demo',
    port: PORT,
    timeout: 300_000,
    stdout: 'ignore',
    env: { DEMO_PORT: String(PORT) },
  },
})
