import {readFile, rm, writeFile} from 'node:fs/promises'
import {platform} from 'node:os'
import {join} from 'node:path'

import {buildApp} from '@sanity/cli-build/_internal/build'
import {testFixture} from '@sanity/cli-test'
import {createMockOutput} from '@sanity/cli-test/mocks/cli-core/SanityCommand'
import {afterEach, describe, expect, test, vi} from 'vitest'

describe('buildApp', {timeout: (platform() === 'win32' ? 120 : 60) * 1000}, () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test.skipIf(platform() === 'win32')(
    'builds a dashboard configuration from a directory without sanity.cli.ts',
    async () => {
      const workDir = await testFixture('basic-app')
      await rm(join(workDir, 'sanity.cli.ts'))
      await writeFile(
        join(workDir, 'src', 'dashboard.ts'),
        `export default {views: (views: unknown[]) => views}\n`,
      )
      vi.stubEnv('MFE_VITE_NO_TEST_ENV_CHECK', 'true')
      const output = createMockOutput()

      await buildApp({
        appId: undefined,
        appTitle: undefined,
        autoUpdatesEnabled: false,
        checkAppId() {},
        compareDependencyVersions: async () => ({mismatched: [], unresolvedPrerelease: []}),
        determineBasePath: () => '/',
        entry: undefined,
        eventListener: {},
        exposes: {config: {appType: 'dashboard', src: './src/dashboard.ts'}},
        isBlueprints: true,
        isWorkbenchApp: true,
        minify: false,
        outDir: join(workDir, 'dist'),
        output,
        reactCompiler: false,
        schemaExtraction: undefined,
        sourceMap: false,
        stats: false,
        unattendedMode: true,
        vite: undefined,
        workDir,
      })

      expect(output.error).not.toHaveBeenCalled()
      const manifest = JSON.parse(await readFile(join(workDir, 'dist', 'mf-manifest.json'), 'utf8'))
      expect(manifest.exposes.map((expose: {name: string}) => expose.name)).toStrictEqual([
        'dashboard_config',
      ])
    },
  )
})
