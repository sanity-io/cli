import path from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {mockApi, testCommand} from '@sanity/cli-test'
import {defineApplication} from '@sanity/workbench-cli'
import {cleanAll} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {buildApp} from '../../actions/build/buildApp.js'
import {buildStudio} from '../../actions/build/buildStudio.js'
import {resolveStudioCommandConfig} from '../../actions/targets/blueprintMode.js'
import {resolveStudioCommand} from '../../actions/targets/resolveStudioCommand.js'
import {prepareResourceBindings} from '../../server/resourceBindings.js'
import {BuildCommand} from '../build.js'

vi.mock('../../actions/build/buildApp.js', () => ({buildApp: vi.fn()}))
vi.mock('../../actions/build/buildStudio.js', () => ({buildStudio: vi.fn()}))
vi.mock('../../server/resourceBindings.js', () => ({
  prepareResourceBindings: vi.fn(async () => ({name: 'sanity/resource-bindings'})),
}))
vi.mock('../../actions/targets/blueprintMode.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../actions/targets/blueprintMode.js')>()),
  resolveStudioCommandConfig: vi.fn(async ({loadCliConfig}) => ({
    cliConfig: await loadCliConfig(),
    mode: 'classic' as const,
  })),
}))

vi.mock(import('../../actions/targets/resolveStudioCommand.js'), async (importOriginal) => {
  const actual = await importOriginal()
  return {...actual, resolveStudioCommand: vi.fn(actual.resolveStudioCommand)}
})

const STUDIO: BlueprintStudioResource = {
  autoUpdates: {enabled: true},
  name: 'studio',
  root: 'path',
  slug: 'studio',
  title: 'Studio',
  type: 'sanity.studio',
}

const mocks = {
  cliConfig: {
    // Config loading settles `applicationType` from the `sanity.config.*` next to it.
    app: Object.assign(
      defineApplication({organizationId: 'org-1', slug: 'my-studio', title: 'My Studio'}),
      {applicationType: 'studio' as const},
    ),
  },
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

describe('#build', () => {
  afterEach(() => {
    vi.clearAllMocks()
    cleanAll()
  })

  test('prints the Dashboard summary after a studio build', async () => {
    mockApi({apiVersion: 'v2026-11-27', uri: '/organizations/org-1'}).reply(200, {
      name: 'Acme',
      slug: null,
    })
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: {id: 'my-studio'}})

    const {error, stdout} = await testCommand(BuildCommand, ['--yes'], {
      mocks,
    })

    if (error) throw error
    expect(stdout).toContain('My Studio built in')
    expect(stdout).toContain('Organization  Acme')
  })

  test('bakes the selected Studio resource bindings into the build', async () => {
    const onStackResolved = vi.fn()
    const workDir = path.resolve('/test/other-studio')
    vi.mocked(resolveStudioCommand).mockResolvedValueOnce({
      blueprintDirectory: '/test',
      cliConfig: mocks.cliConfig,
      mode: 'blueprints',
      onStackResolved,
      studio: {...STUDIO, minify: false},
      workDir,
    })
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes', '--studio', 'editorial'], {mocks})

    if (error) throw error
    expect(resolveStudioCommand).toHaveBeenCalledWith(
      expect.objectContaining({studioName: 'editorial'}),
    )
    expect(prepareResourceBindings).toHaveBeenCalledWith(workDir, {
      blueprintDirectory: '/test',
      onStackResolved,
      showProgress: true,
    })
    expect(buildStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        additionalPlugins: [{name: 'sanity/resource-bindings'}],
        flags: expect.objectContaining({minify: false}),
        workDir,
      }),
    )
  })

  test('resolves no bindings in classic mode', async () => {
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes', '--no-blueprints'], {mocks})

    if (error) throw error
    expect(resolveStudioCommandConfig).toHaveBeenCalledWith(
      expect.objectContaining({blueprints: false, workDir: path.resolve('/test/path')}),
    )
    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(buildStudio).toHaveBeenCalledWith(expect.objectContaining({additionalPlugins: []}))
  })

  test('minifies without source maps by default', async () => {
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    if (error) throw error
    expect(buildStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        flags: expect.objectContaining({minify: true, 'source-maps': false}),
      }),
    )
  })

  test("uses defineStudio's minify and sourceMap as flag defaults", async () => {
    vi.mocked(resolveStudioCommandConfig).mockResolvedValueOnce({
      cliConfig: mocks.cliConfig,
      mode: 'blueprints',
      studio: {...STUDIO, minify: false, sourceMap: true},
    })
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    if (error) throw error
    expect(buildStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        flags: expect.objectContaining({minify: false, 'source-maps': true}),
      }),
    )
  })

  test('lets a command line flag win over the defineStudio default', async () => {
    vi.mocked(resolveStudioCommandConfig).mockResolvedValueOnce({
      cliConfig: mocks.cliConfig,
      mode: 'blueprints',
      studio: {...STUDIO, minify: false, sourceMap: true},
    })
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes', '--minify', '--no-source-maps'], {
      mocks,
    })

    if (error) throw error
    expect(buildStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        flags: expect.objectContaining({minify: true, 'source-maps': false}),
      }),
    )
  })

  test('prints no summary when the version mismatch prompt stops the build', async () => {
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error, stdout} = await testCommand(BuildCommand, ['--yes'], {
      mocks,
    })

    if (error) throw error
    expect(buildStudio).toHaveBeenCalled()
    expect(stdout).not.toContain('built in')
  })

  test('prints the upgrade notice after building an app without defineApplication', async () => {
    mockApi({
      apiVersion: 'v2026-11-07',
      uri: '/organizations/org-1/preferences/dashboard.dashboard-2-org-opt-in',
    }).reply(200, {activeValue: true})
    vi.mocked(buildApp).mockResolvedValue({mfManifest: undefined})

    const {error, stdout} = await testCommand(BuildCommand, ['--yes'], {
      mocks: {
        ...mocks,
        cliConfig: {app: {organizationId: 'org-1', title: 'Product Catalog'}},
        projectRoot: {...mocks.projectRoot, path: '/test/path/sanity.cli.ts', type: 'app' as const},
      },
    })

    if (error) throw error
    expect(buildApp).toHaveBeenCalled()
    expect(stdout).toContain('↑ Upgrade available for Product Catalog')
  })
})
