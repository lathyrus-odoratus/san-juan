import { defineConfig, devices } from '@playwright/test'

// Pick up PORT from .env like the dev server does; shell variables still win. CI has no .env.
try {
  process.loadEnvFile('.env')
} catch {
  // No .env file: keep the shell environment as is.
}

const port = Number(process.env.PORT) || 3000
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? 'github' : 'html',
  use: {
    baseURL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run dev',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
    env: {
      PORT: String(port),
      // Session cookies need a 32+ character secret; CI has no real one.
      NUXT_SESSION_SECRET: process.env.NUXT_SESSION_SECRET ?? 'e2e-only-session-secret-not-for-production',
    },
  },
})
