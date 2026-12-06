import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['audit/phase2/**/*.test.ts'],
    fileParallelism: false,
  },
})
