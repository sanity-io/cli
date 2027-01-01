import {defineConfig} from 'vitest/config'

export default defineConfig({
  server: {
    watch: {
      ignored: ['**/tmp/**/*'],
    },
  },
  test: {
    disableConsoleIntercept: true,
    environment: 'node',
    exclude: ['**/node_modules/**', '**/dist/**', 'helpers/**/__tests__/**'],
    globals: false,
    // 1. Pack @sanity/cli into a tarball and extract to tmp/ for realistic E2E testing
    // 2. Initialize test fixtures (copies fixtures, installs deps)
    globalSetup: ['./globalSetup.ts'],
    hookTimeout: 120_000,
    setupFiles: ['../../../test/vitest/setup.ts'],
    // E2E tests spawn real processes and need longer timeouts
    testTimeout: 30_000,
  },
})
