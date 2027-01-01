import {createHash} from 'node:crypto'

import {determineAgent} from '@vercel/detect-agent'
import {defineConfig} from 'vitest/config'

const {isAgent: IS_AGENT} = await determineAgent()
const cwdHash = createHash('sha1').update(process.cwd()).digest('hex').slice(0, 8)
const OUTPUT_FILE = IS_AGENT ? {json: `/tmp/test-results-${cwdHash}.json`} : undefined

export default defineConfig({
  // This is needed to avoid listening to changes in the tmp directory
  // Without this, watch will go in an infinite loop
  server: {
    watch: {
      ignored: ['**/tmp/**/*'],
    },
  },
  test: {
    coverage: {
      exclude: [
        '**/*.{test,spec,stories,d}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}',
        'fixtures/**',
        'templates/**',
        // Vitest 4.0 no longer auto-excludes these directories
        '**/dist/**',
        '**/tmp/**',
        '**/test/**',
        '**/__tests__/**',
        '**/coverage/**',
        '**/.git/**',
      ],
      include: ['**/*.{ts,tsx}'],
      provider: 'istanbul',
      reporter: ['html', 'json', 'json-summary'],
    },
    // Add explicit exclude for test execution
    exclude: ['**/node_modules/**', '**/dist/**', '**/tmp/**', '**/.git/**'],
    experimental: {
      // Show top-ten worst import times after test runs, helping to identify poorly-mocked tests and heavy import paths
      importDurations: {
        limit: 10,
        print: true,
      },
    },
    onUnhandledError(error) {
      /**
       * Ignore worker unexpected exit errors due to SIGSEGV from rolldown v1.0.1+: https://github.com/rolldown/rolldown/issues/9722
       * Node 22 still exhibits SIGABRT issues, and Windows exhibits lots of .. issues.
       */
      if (
        process.env.CI === 'true' &&
        (process.version.startsWith('v22.') || process.platform === 'win32') &&
        error.message.includes('Worker forks emitted error')
      ) {
        return false
      }
    },
    outputFile: OUTPUT_FILE,
    projects: [
      'packages/@sanity/cli/vitest.config.ts',
      'packages/@sanity/cli/vitest.config.integration.ts',
      'packages/@sanity/cli-build/vitest.config.ts',
      'packages/@sanity/cli-core',
      {
        root: './packages/@sanity/cli-evals',
        test: {
          include: ['src/**/__tests__/**/*.test.ts'],
          name: '@sanity/cli-evals/unit',
        },
      },
      {
        root: './packages/@sanity/cli-e2e',
        test: {
          include: ['helpers/**/__tests__/**/*.test.ts'],
          name: '@sanity/cli-e2e/unit',
        },
      },
      'packages/@sanity/cli-setup/vitest.config.ts',
      'packages/@sanity/cli-test/vitest.config.ts',
      'packages/@sanity/workbench-cli/vitest.config.ts',
      'packages/@sanity/workbench-cli/vitest.config.integration.ts',
      'packages/create-sanity',
    ],
    reporters: ['default', ...(IS_AGENT ? ['json'] : [])],
  },
})
