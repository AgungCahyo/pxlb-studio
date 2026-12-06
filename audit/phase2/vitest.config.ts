import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const rootDir = fileURLToPath(new URL('../..', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@pxlb/document': `${rootDir}packages/document/src/index.ts`,
      '@pxlb/engine': `${rootDir}packages/engine/src/index.ts`,
    },
  },
  test: {
    include: ['audit/phase2/**/*.test.ts'],
    fileParallelism: false,
  },
})
