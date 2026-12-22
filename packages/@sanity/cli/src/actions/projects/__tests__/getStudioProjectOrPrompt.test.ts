import {ProjectRootNotFoundError} from '@sanity/cli-core'
import {afterEach, expect, test, vi} from 'vitest'

import {promptForProject} from '../../../prompts/promptForProject.js'
import {withBlueprintResourceBindings} from '../../../util/withBlueprintResourceBindings.js'
import {getLinkedStudioProjectId} from '../getLinkedStudioProjectId.js'
import {getStudioProjectOrPrompt} from '../getStudioProjectOrPrompt.js'

vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject: vi.fn()}))
vi.mock('../../../util/withBlueprintResourceBindings.js', () => ({
  withBlueprintResourceBindings: vi.fn(),
}))
vi.mock('../getLinkedStudioProjectId.js', () => ({getLinkedStudioProjectId: vi.fn()}))

const getStudioRoot = async () => ({
  directory: '/studio',
  path: '/studio/sanity.config.ts',
  type: 'studio' as const,
})

afterEach(() => vi.resetAllMocks())

test('uses a declared Studio project without prompting', async () => {
  vi.mocked(withBlueprintResourceBindings).mockImplementation(async (_, run) => run(true))
  vi.mocked(getLinkedStudioProjectId).mockResolvedValue('studio-project')

  await expect(getStudioProjectOrPrompt({getProjectRoot: getStudioRoot})).resolves.toBe(
    'studio-project',
  )
  expect(getLinkedStudioProjectId).toHaveBeenCalledExactlyOnceWith('/studio')
  expect(promptForProject).not.toHaveBeenCalled()
})

test('prompts when the Studio cannot supply a project', async () => {
  vi.mocked(withBlueprintResourceBindings).mockImplementation(async (_, run) => run(false))
  vi.mocked(promptForProject).mockResolvedValue('selected-project')

  await expect(getStudioProjectOrPrompt({getProjectRoot: getStudioRoot})).resolves.toBe(
    'selected-project',
  )
  expect(getLinkedStudioProjectId).not.toHaveBeenCalled()
})

test('prompts outside a project directory and propagates unexpected root lookup errors', async () => {
  const getProjectRoot = vi.fn().mockRejectedValueOnce(new ProjectRootNotFoundError('No project'))
  vi.mocked(promptForProject).mockResolvedValue('selected-project')

  await expect(getStudioProjectOrPrompt({getProjectRoot})).resolves.toBe('selected-project')
  const invalidConfig = new Error('Invalid project')
  getProjectRoot.mockRejectedValueOnce(invalidConfig)
  await expect(getStudioProjectOrPrompt({getProjectRoot})).rejects.toBe(invalidConfig)
})
