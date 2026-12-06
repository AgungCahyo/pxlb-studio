import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const rootDir = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@pxlb/document': `${rootDir}packages/document/src/index.ts`,
      '@pxlb/engine': `${rootDir}packages/engine/src/index.ts`,
      '@pxlb/volumetric': `${rootDir}packages/volumetric/src/index.ts`,
    },
  },
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', 'apps/studio-web/e2e/**'],
  },
})
