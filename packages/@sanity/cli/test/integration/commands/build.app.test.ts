import {readdir, readFile, writeFile} from 'node:fs/promises'
import {platform} from 'node:os'
import {join} from 'node:path'

import {testCommand, testFixture} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {BuildCommand} from '../../../src/commands/build.js'

const mockedConfirm = vi.hoisted(() => vi.fn())
const mockedSelect = vi.hoisted(() => vi.fn())
const mockedCompareDependencyVersions = vi.hoisted(() => vi.fn())
const mockedIsInteractive = vi.hoisted(() => vi.fn(() => true))

vi.mock(import('@sanity/cli-build/_internal/build'), async (importOriginal) => {
  const original = await importOriginal()
  return {
    ...original,
    compareDependencyVersions: mockedCompareDependencyVersions,
  }
})

vi.mock(import('@sanity/cli-core/ux'), async (importOriginal) => {
  const original = await importOriginal()
  return {
    ...original,
    confirm: mockedConfirm,
    select: mockedSelect,
  }
})

vi.mock(import('@sanity/cli-core'), async (importOriginal) => {
  const original = await importOriginal()
  return {
    ...original,
    isInteractive: mockedIsInteractive,
  }
})

vi.mock(import('@sanity/workbench-cli/notices'), async (importOriginal) => ({
  ...(await importOriginal()),
  getUpgradeNotice: vi.fn(async () => undefined),
}))

describe('#build app', {timeout: (platform() === 'win32' ? 120 : 60) * 1000}, () => {
  beforeEach(() => {
    mockedConfirm.mockResolvedValue(true)
    mockedSelect.mockResolvedValue('disable-auto-updates')
    mockedCompareDependencyVersions.mockResolvedValue({mismatched: [], unresolvedPrerelease: []})
    mockedIsInteractive.mockReturnValue(true)
  })

  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test('should build the "basic-app" example with auto-updates', async () => {
    const cwd = await testFixture('basic-app')
    process.chdir(cwd)

    const {error, stderr, stdout} = await testCommand(BuildCommand, ['--yes'])

    if (error) throw error
    expect(stdout).toContain('Building with auto-updates enabled')
    expect(stderr).toContain('Clean output folder')
    expect(stderr).toContain('Build Sanity application')

    const outputFolder = join(cwd, 'dist')
    const files = await readdir(outputFolder)
    expect(files).toContain('index.html')
    expect(files).toContain('static')

    const indexHtml = await readFile(join(outputFolder, 'index.html'), 'utf8')
    expect(indexHtml).toContain('importmap')
  })

  test('should build with --source-maps and --stats flags and injects environment variables', async () => {
    const cwd = await testFixture('basic-app')
    process.chdir(cwd)

    vi.stubEnv('SANITY_APP_TEST_VAR', 'test-value')

    const {error, stderr, stdout} = await testCommand(BuildCommand, [
      '--yes',
      '--source-maps',
      '--stats',
    ])

    if (error) throw error
    const staticFiles = await readdir(join(cwd, 'dist', 'static'))
    expect(staticFiles.some((file) => file.endsWith('.map'))).toBe(true)
    expect(stdout).toContain('Largest module files:')
    expect(stderr).toContain('Build Sanity application')
    expect(stdout).toContain('SANITY_APP_TEST_VAR')
  })

  test.each([
    {
      config:
        `import {defineCliConfig} from 'sanity/cli'\n` +
        `export default defineCliConfig({\n` +
        `  app: {entry: './src/App.tsx', organizationId: 'org-id'},\n` +
        `  deployment: {appId: 'app-id', autoUpdates: true},\n` +
        `  reactCompiler: {compilationMode: 'all', target: '19'},\n` +
        `})\n`,
      name: 'react compiler config',
    },
    {
      config:
        `import {defineCliConfig} from 'sanity/cli'\n` +
        `export default defineCliConfig({\n` +
        `  app: {entry: './src/App.tsx', organizationId: 'org-id'},\n` +
        `  deployment: {appId: 'app-id', autoUpdates: true},\n` +
        `  reactCompiler: {compilationMode: 'all', target: '19', transform: 'oxc'},\n` +
        `})\n`,
      name: 'oxc react compiler config',
    },
    {
      config:
        `import {defineCliConfig} from 'sanity/cli'\n` +
        `export default defineCliConfig({\n` +
        `  app: {entry: './src/App.tsx', organizationId: 'org-id'},\n` +
        `  deployment: {appId: 'app-id', autoUpdates: true},\n` +
        `  vite: (config) => ({...config, define: {...config.define, 'import.meta.env.CUSTOM_VAR': JSON.stringify('custom-value')}}),\n` +
        `})\n`,
      name: 'custom vite config',
    },
  ])('should build with $name', async ({config}) => {
    const cwd = await testFixture('basic-app')
    process.chdir(cwd)

    await writeFile(join(cwd, 'sanity.cli.ts'), config)

    const {error, stderr} = await testCommand(BuildCommand, ['--yes'])

    if (error) throw error
    expect(stderr).toContain('Build Sanity application')

    const files = await readdir(join(cwd, 'dist'))
    expect(files).toContain('index.html')
  })

  // Skipped on Windows for the same in-process federation reason as `build.studio.test.ts`.
  test.skipIf(platform() === 'win32')(
    'should expose a window view without `entry` as the federated App',
    async () => {
      const cwd = await testFixture('basic-app')
      process.chdir(cwd)

      await writeFile(
        join(cwd, 'sanity.cli.ts'),
        `import {defineApplication, defineCliConfig, defineWindowView} from 'sanity/cli'\n` +
          `export default defineCliConfig({\n` +
          `  app: defineApplication({\n` +
          `    organizationId: 'org-id',\n` +
          `    slug: 'basic-app',\n` +
          `    title: 'Basic App',\n` +
          `    views: [defineWindowView({name: 'main', src: './src/App.tsx', title: 'Main'})],\n` +
          `  }),\n` +
          `  deployment: {autoUpdates: false},\n` +
          `})\n`,
      )
      vi.stubEnv('MFE_VITE_NO_TEST_ENV_CHECK', 'true')

      const {error, stdout} = await testCommand(BuildCommand, ['--yes'], {config: {root: cwd}})

      if (error) throw error
      const manifest = JSON.parse(await readFile(join(cwd, 'dist', 'mf-manifest.json'), 'utf8'))
      expect(manifest.exposes.map((expose: {name: string}) => expose.name)).toContain('App')
      expect(stdout).toContain('Basic App built in')
    },
  )

  // `sanity/cli` from the fixture's installed `sanity` predates `defineDashboard`, so the
  // config imports it from source. Skipped on Windows for the same reason as above.
  test.skipIf(platform() === 'win32')(
    'exposes dashboard_config for a dashboard configuration',
    async () => {
      const cwd = await testFixture('basic-app')
      process.chdir(cwd)
      const defineApp = join(import.meta.dirname, '../../../../workbench-cli/src/defineApp.ts')

      await writeFile(
        join(cwd, 'sanity.cli.ts'),
        `import {defineDashboard} from ${JSON.stringify(defineApp)}\n` +
          `export default {\n` +
          `  app: defineDashboard({organizationId: 'org-id', src: './src/dashboard.ts'}),\n` +
          `}\n`,
      )
      await writeFile(
        join(cwd, 'src', 'dashboard.ts'),
        `export default {views: (views: unknown[]) => views}\n`,
      )
      vi.stubEnv('MFE_VITE_NO_TEST_ENV_CHECK', 'true')

      const {error} = await testCommand(BuildCommand, ['--yes'], {config: {root: cwd}})

      if (error) throw error
      const manifest = JSON.parse(await readFile(join(cwd, 'dist', 'mf-manifest.json'), 'utf8'))
      expect(manifest.exposes.map((expose: {name: string}) => expose.name)).toStrictEqual([
        'dashboard_config',
      ])
    },
  )
})
