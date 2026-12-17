import path from 'node:path'

import {type BlueprintStudioResource} from '@sanity/blueprints'
import {NotFoundError} from '@sanity/cli-core/errors'
import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {previewAction} from '../../actions/preview/previewAction.js'
import {usesResourceDiscovery} from '../../server/resourceBindings.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'
import {PreviewCommand} from '../preview.js'

vi.mock('../../actions/preview/previewAction.js', () => ({previewAction: vi.fn()}))
vi.mock('../../server/resourceBindings.js', () => ({usesResourceDiscovery: vi.fn()}))
vi.mock('../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig: vi.fn()}))
vi.mock('../../util/blueprintStudio.js', () => ({findBlueprintStudio: vi.fn()}))
vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  tryFindStudioConfigPath: vi.fn(async () => '/test/studio/sanity.config.ts'),
}))

const projectRoot = {
  directory: '/test/studio',
  path: '/test/studio/sanity.config.ts',
  type: 'studio' as const,
}
const workDir = path.resolve('/test/studio')
const missingCliConfig = new NotFoundError('No CLI config found at /test/studio/sanity.cli.(ts|js)')

const STUDIO: BlueprintStudioResource = {
  autoUpdates: {enabled: true},
  name: 'studio',
  root: 'studio',
  slug: 'studio',
  title: 'Studio',
  type: 'sanity.studio',
}

function inBlueprint(studio: BlueprintStudioResource | undefined) {
  vi.mocked(hasBlueprintConfig).mockReturnValue(true)
  vi.mocked(findBlueprintStudio).mockResolvedValue({
    blueprintPath: '/test/sanity.blueprint.ts',
    status: 'loaded',
    studio,
  })
}

afterEach(() => {
  vi.resetAllMocks()
})

describe('#preview', () => {
  test('previews a declared studio in Blueprints mode without sanity.cli', async () => {
    inBlueprint(STUDIO)
    vi.mocked(previewAction).mockResolvedValue({close: vi.fn()})

    const {error} = await testCommand(PreviewCommand, [], {
      mocks: {cliConfigError: missingCliConfig, projectRoot},
    })

    if (error) throw error
    expect(previewAction).toHaveBeenCalledWith(
      expect.objectContaining({blueprintMode: 'blueprints', cliConfig: {}, workDir}),
    )
  })

  test('previews a studio outside a Blueprint in classic mode', async () => {
    vi.mocked(hasBlueprintConfig).mockReturnValue(false)
    vi.mocked(previewAction).mockResolvedValue({close: vi.fn()})
    const cliConfig = {api: {projectId: 'abc123'}}

    const {error} = await testCommand(PreviewCommand, [], {mocks: {cliConfig, projectRoot}})

    if (error) throw error
    expect(usesResourceDiscovery).not.toHaveBeenCalled()
    expect(previewAction).toHaveBeenCalledWith(
      expect.objectContaining({blueprintMode: 'classic', cliConfig}),
    )
  })

  test('still requires sanity.cli in classic mode', async () => {
    inBlueprint(STUDIO)
    vi.mocked(usesResourceDiscovery).mockResolvedValue(false)

    const {error} = await testCommand(PreviewCommand, ['--no-blueprints'], {
      mocks: {cliConfigError: missingCliConfig, projectRoot},
    })

    expect(error?.message).toContain('No CLI config found')
    expect(previewAction).not.toHaveBeenCalled()
  })

  test('--no-blueprints fails early when sanity.config uses discovery', async () => {
    inBlueprint(STUDIO)
    vi.mocked(usesResourceDiscovery).mockResolvedValue(true)

    const {error} = await testCommand(PreviewCommand, ['--no-blueprints'], {
      mocks: {cliConfig: {}, projectRoot},
    })

    expect(error?.message).toContain('This project uses `@sanity/blueprints/discovery`')
    expect(error?.message).toContain('Rerun without `--no-blueprints`.')
    expect(previewAction).not.toHaveBeenCalled()
  })

  test('tells an undeclared studio that uses discovery to declare it', async () => {
    inBlueprint(undefined)
    vi.mocked(usesResourceDiscovery).mockResolvedValue(true)

    const {error} = await testCommand(PreviewCommand, [], {mocks: {cliConfig: {}, projectRoot}})

    expect(error?.message).toContain('Declare this studio in /test/sanity.blueprint.ts')
    expect(previewAction).not.toHaveBeenCalled()
  })
})
