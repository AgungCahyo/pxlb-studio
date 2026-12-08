import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from '@playwright/test'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))
const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://127.0.0.1:3000'
const CONTAINER_HEADLESS_SHELL =
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell'

function resolveBrowserLaunchConfig() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return {
      launchOptions: {
        executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      },
    }
  }
  if (existsSync(CONTAINER_HEADLESS_SHELL)) {
    return {
      launchOptions: {
        executablePath: CONTAINER_HEADLESS_SHELL,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      },
    }
  }
  if (process.env.PLAYWRIGHT_CHANNEL === 'chrome') {
    return { channel: 'chrome' as const }
  }
  if (process.env.CI) {
    return {
      launchOptions: {
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      },
    }
  }
  return { channel: 'chrome' as const }
}

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  workers: 1,
  timeout: 30_000,
  expect: { timeout: 5_000 },
  reporter: [['list']],
  use: {
    baseURL,
    ...resolveBrowserLaunchConfig(),
    headless: true,
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev --workspace @pxlb/studio-web',
    cwd: rootDir,
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
