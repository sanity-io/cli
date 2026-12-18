import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {withStudioWorkerBindings} from '@sanity/cli-core/tasks'
import {beforeEach, expect, test, vi} from 'vitest'

import {readResourceBindings} from '../../server/resourceBindings.js'
import {withBlueprintResourceBindings} from '../withBlueprintResourceBindings.js'

vi.mock('@sanity/cli-core/executionContext', () => ({getCliExecutionContext: vi.fn()}))
vi.mock('@sanity/cli-core/tasks', () => ({withStudioWorkerBindings: vi.fn()}))
vi.mock(import('../../server/resourceBindings.js'), () => ({readResourceBindings: vi.fn()}))

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(withStudioWorkerBindings).mockImplementation((_resolve, run) => run())
})

test('runs with the existing CLI execution context without installing a resolver', () => {
  vi.mocked(getCliExecutionContext).mockReturnValue({})
  const run = vi.fn(() => 'result')

  expect(withBlueprintResourceBindings(run)).toBe('result')
  expect(run).toHaveBeenCalledOnce()
  expect(withStudioWorkerBindings).not.toHaveBeenCalled()
  expect(readResourceBindings).not.toHaveBeenCalled()
})

test('shares an in-flight lookup only within the same working directory and operation', async () => {
  const firstStudio = [{id: 'abcd1234', name: 'content', type: 'sanity.project'}]
  const secondStudio = [{id: 'wxyz6789', name: 'content', type: 'sanity.project'}]
  const updatedFirstStudio = [{id: 'abcd5678', name: 'content', type: 'sanity.project'}]
  vi.mocked(readResourceBindings)
    .mockResolvedValueOnce(firstStudio)
    .mockResolvedValueOnce(secondStudio)
    .mockResolvedValueOnce(updatedFirstStudio)

  expect(withBlueprintResourceBindings(() => 'result')).toBe('result')
  expect(readResourceBindings).not.toHaveBeenCalled()
  const [[resolve]] = vi.mocked(withStudioWorkerBindings).mock.calls

  const firstLookup = resolve('/first-studio')
  expect(resolve('/first-studio')).toBe(firstLookup)
  await expect(Promise.all([firstLookup, resolve('/second-studio')])).resolves.toEqual([
    firstStudio,
    secondStudio,
  ])

  withBlueprintResourceBindings(() => {})
  const [, [resolveAgain]] = vi.mocked(withStudioWorkerBindings).mock.calls
  await expect(resolveAgain('/first-studio')).resolves.toEqual(updatedFirstStudio)
  expect(vi.mocked(readResourceBindings).mock.calls).toEqual([
    ['/first-studio'],
    ['/second-studio'],
    ['/first-studio'],
  ])
})
