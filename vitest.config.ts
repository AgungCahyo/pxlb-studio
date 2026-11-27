import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: [
      'tests/**/*.test.ts',
      'packages/**/*.test.ts',
      'apps/studio-web/src/**/*.test.ts',
    ],
    exclude: ['node_modules/**', 'dist/**', 'coverage/**'],
    clearMocks: true,
    restoreMocks: true,
  },
})
