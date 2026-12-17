import path from 'node:path'

import {mockApi, testCommand} from '@sanity/cli-test'
import {defineApplication} from '@sanity/workbench-cli'
import {cleanAll} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {buildApp} from '../../actions/build/buildApp.js'
import {buildStudio} from '../../actions/build/buildStudio.js'
import {prepareResourceBindings, usesResourceDiscovery} from '../../server/resourceBindings.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {BuildCommand} from '../build.js'

vi.mock('../../actions/build/buildApp.js', () => ({buildApp: vi.fn()}))
vi.mock('../../actions/build/buildStudio.js', () => ({buildStudio: vi.fn()}))
vi.mock('../../server/resourceBindings.js', () => ({
  prepareResourceBindings: vi.fn(async () => ({name: 'sanity/resource-bindings'})),
  usesResourceDiscovery: vi.fn(async () => false),
}))
// The tests run in a studio the blueprint declares unless they say otherwise
vi.mock('../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig: vi.fn(() => true)}))
vi.mock('../../util/blueprintStudio.js', () => ({
  findBlueprintStudio: vi.fn(async () => ({
    blueprintPath: '/test/sanity.blueprint.ts',
    status: 'loaded',
    studio: {
      autoUpdates: {enabled: true},
      name: 'studio',
      root: 'path',
      slug: 'studio',
      title: 'Studio',
      type: 'sanity.studio',
    },
  })),
}))
vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  tryFindStudioConfigPath: vi.fn(async () => '/test/path/sanity.config.ts'),
}))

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

  test('bakes the resource bindings into the build', async () => {
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    if (error) throw error
    expect(prepareResourceBindings).toHaveBeenCalledWith(path.resolve('/test/path'), {
      showProgress: true,
    })
    expect(buildStudio).toHaveBeenCalledWith(
      expect.objectContaining({additionalPlugins: [{name: 'sanity/resource-bindings'}]}),
    )
  })

  test('--no-blueprints ignores the Blueprint and resolves no bindings', async () => {
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes', '--no-blueprints'], {mocks})

    if (error) throw error
    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(buildStudio).toHaveBeenCalledWith(expect.objectContaining({additionalPlugins: []}))
  })

  test('--no-blueprints fails early when the studio uses discovery', async () => {
    vi.mocked(usesResourceDiscovery).mockResolvedValueOnce(true)

    const {error} = await testCommand(BuildCommand, ['--yes', '--no-blueprints'], {mocks})

    expect(error?.message).toContain('This project uses `@sanity/blueprints/discovery`')
    expect(error?.message).toContain('Rerun without `--no-blueprints`.')
    expect(buildStudio).not.toHaveBeenCalled()
  })

  test('builds a studio the blueprint does not declare in classic mode', async () => {
    vi.mocked(findBlueprintStudio).mockResolvedValueOnce({
      blueprintPath: '/test/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    if (error) throw error
    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(buildStudio).toHaveBeenCalledWith(expect.objectContaining({additionalPlugins: []}))
  })

  test('tells an undeclared studio that uses discovery to declare it', async () => {
    vi.mocked(findBlueprintStudio).mockResolvedValueOnce({
      blueprintPath: '/test/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })
    vi.mocked(usesResourceDiscovery).mockResolvedValueOnce(true)

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    expect(error?.message).toContain('Declare this studio in /test/sanity.blueprint.ts')
    expect(buildStudio).not.toHaveBeenCalled()
  })

  test('adds no plugin outside a Blueprint', async () => {
    vi.mocked(prepareResourceBindings).mockResolvedValueOnce(undefined)
    vi.mocked(buildStudio).mockResolvedValue({mfManifest: undefined})

    const {error} = await testCommand(BuildCommand, ['--yes'], {mocks})

    if (error) throw error
    expect(buildStudio).toHaveBeenCalledWith(expect.objectContaining({additionalPlugins: []}))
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
