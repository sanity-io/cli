import path from 'node:path'

import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {previewAction} from '../../actions/preview/previewAction.js'
import {resolveStudioCommandConfig} from '../../actions/targets/blueprintMode.js'
import {PreviewCommand} from '../preview.js'

vi.mock('../../actions/preview/previewAction.js', () => ({previewAction: vi.fn()}))
vi.mock('../../actions/targets/blueprintMode.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../actions/targets/blueprintMode.js')>()),
  resolveStudioCommandConfig: vi.fn(async ({loadCliConfig}) => ({
    cliConfig: await loadCliConfig(),
    mode: 'classic' as const,
  })),
}))

const projectRoot = {
  directory: '/test/studio',
  path: '/test/studio/sanity.config.ts',
  type: 'studio' as const,
}
const workDir = path.resolve('/test/studio')

afterEach(() => {
  vi.clearAllMocks()
})

describe('#preview', () => {
  test('passes the mode and the CLI config the Blueprint resolved to the preview server', async () => {
    vi.mocked(resolveStudioCommandConfig).mockResolvedValueOnce({
      cliConfig: {},
      mode: 'blueprints',
    })
    vi.mocked(previewAction).mockResolvedValue({close: vi.fn()})

    const {error} = await testCommand(PreviewCommand, [], {mocks: {projectRoot}})

    if (error) throw error
    expect(previewAction).toHaveBeenCalledWith(
      expect.objectContaining({blueprintMode: 'blueprints', cliConfig: {}, workDir}),
    )
  })

  test('previews in classic mode with sanity.cli and --no-blueprints', async () => {
    vi.mocked(previewAction).mockResolvedValue({close: vi.fn()})
    const cliConfig = {api: {projectId: 'abc123'}}

    const {error} = await testCommand(PreviewCommand, ['--no-blueprints'], {
      mocks: {cliConfig, projectRoot},
    })

    if (error) throw error
    expect(resolveStudioCommandConfig).toHaveBeenCalledWith(
      expect.objectContaining({blueprints: false, workDir}),
    )
    expect(previewAction).toHaveBeenCalledWith(
      expect.objectContaining({blueprintMode: 'classic', cliConfig}),
    )
  })
})
