import { existsSync } from 'node:fs'
import { defineConfig } from '@playwright/test'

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
  return { channel: 'chrome' as const }
}

export default defineConfig({
  testDir: '.',
  testMatch: 'runtime.spec.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3000',
    ...resolveBrowserLaunchConfig(),
    headless: true,
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: 'npm run dev --workspace @pxlb/studio-web',
    cwd: '../..',
    url: 'http://127.0.0.1:3000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
