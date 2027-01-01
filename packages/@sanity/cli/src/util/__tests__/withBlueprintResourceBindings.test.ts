import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {withStudioWorkerBindings} from '@sanity/cli-core/tasks'
import {beforeEach, expect, test, vi} from 'vitest'

import {
  assertNoResourceDiscoveryInClassicMode,
  getClassicModeFix,
  resolveStudioBlueprintMode,
} from '../../actions/targets/blueprintMode.js'
import {readResourceBindings} from '../../server/resourceBindings.js'
import {withBlueprintResourceBindings} from '../withBlueprintResourceBindings.js'

vi.mock('@sanity/cli-core/executionContext', () => ({getCliExecutionContext: vi.fn()}))
vi.mock('@sanity/cli-core/tasks', () => ({withStudioWorkerBindings: vi.fn()}))
vi.mock(import('../../actions/targets/blueprintMode.js'), () => ({
  assertNoResourceDiscoveryInClassicMode: vi.fn(),
  getClassicModeFix: vi.fn(),
  resolveStudioBlueprintMode: vi.fn(),
}))
vi.mock(import('../../server/resourceBindings.js'), () => ({readResourceBindings: vi.fn()}))

const workDir = '/studio'

beforeEach(() => {
  vi.resetAllMocks()
  vi.mocked(withStudioWorkerBindings).mockImplementation((_root, _resolve, run) => run())
})

test('keeps embedded callers isolated from the checkout', async () => {
  vi.mocked(getCliExecutionContext).mockReturnValue({})
  const run = vi.fn(() => 'result')

  await expect(withBlueprintResourceBindings({workDir}, run)).resolves.toBe('result')
  expect(run).toHaveBeenCalledExactlyOnceWith(false)
  expect(resolveStudioBlueprintMode).not.toHaveBeenCalled()
  expect(withStudioWorkerBindings).not.toHaveBeenCalled()
})

test('runs standalone Studios without installing a resolver or checking discovery', async () => {
  vi.mocked(resolveStudioBlueprintMode).mockResolvedValue({mode: 'classic', reason: 'no-blueprint'})
  const run = vi.fn()

  await withBlueprintResourceBindings({workDir}, run)

  expect(run).toHaveBeenCalledExactlyOnceWith(false)
  expect(withStudioWorkerBindings).not.toHaveBeenCalled()
  expect(assertNoResourceDiscoveryInClassicMode).not.toHaveBeenCalled()
})

test('checks the selected config for discovery when opted out', async () => {
  const configPath = '/studio/custom.config.ts'
  const mode = {mode: 'classic', reason: 'opted-out'} as const
  vi.mocked(resolveStudioBlueprintMode).mockResolvedValue(mode)
  vi.mocked(getClassicModeFix).mockResolvedValue('Enable Blueprints')
  vi.mocked(assertNoResourceDiscoveryInClassicMode).mockImplementation(async (_workDir, fix) => {
    if (typeof fix !== 'function') throw new TypeError('Expected a callback')
    throw new Error(await fix())
  })
  const run = vi.fn()

  await expect(
    withBlueprintResourceBindings({blueprints: false, configPath, workDir}, run),
  ).rejects.toThrow('Enable Blueprints')

  expect(resolveStudioBlueprintMode).toHaveBeenCalledExactlyOnceWith(false, workDir, configPath)
  expect(assertNoResourceDiscoveryInClassicMode).toHaveBeenCalledExactlyOnceWith(
    workDir,
    expect.any(Function),
    configPath,
  )
  expect(getClassicModeFix).toHaveBeenCalledExactlyOnceWith(mode, workDir)
  expect(run).not.toHaveBeenCalled()
  expect(withStudioWorkerBindings).not.toHaveBeenCalled()
})

test('lets diagnostic callers inspect classic configs themselves', async () => {
  vi.mocked(resolveStudioBlueprintMode).mockResolvedValue({mode: 'classic', reason: 'opted-out'})
  const run = vi.fn()

  await withBlueprintResourceBindings({checkClassicDiscovery: false, workDir}, run)

  expect(run).toHaveBeenCalledExactlyOnceWith(false)
  expect(assertNoResourceDiscoveryInClassicMode).not.toHaveBeenCalled()
})

test('loads bindings lazily, retries a failed lookup, and shares a success within the operation', async () => {
  vi.mocked(resolveStudioBlueprintMode).mockResolvedValue({
    blueprintPath: '/checkout/sanity.blueprint.ts',
    mode: 'blueprints',
    reason: 'declared',
    studio: {
      autoUpdates: {enabled: true},
      name: 'studio',
      root: 'studio',
      slug: 'studio',
      title: 'Studio',
      type: 'sanity.studio',
    },
  })
  const bindings = [{id: 'abcd1234', name: 'content', type: 'sanity.project'}]
  vi.mocked(readResourceBindings)
    .mockRejectedValueOnce(new Error('Stack unavailable'))
    .mockResolvedValue(bindings)

  const run = vi.fn(() => 'result')
  await expect(withBlueprintResourceBindings({workDir}, run)).resolves.toBe('result')
  expect(run).toHaveBeenCalledExactlyOnceWith(true)
  expect(readResourceBindings).not.toHaveBeenCalled()

  const [[root, resolve]] = vi.mocked(withStudioWorkerBindings).mock.calls
  expect(root).toBe(workDir)
  await expect(resolve()).rejects.toThrow('Stack unavailable')
  const pending = resolve()
  expect(resolve()).toBe(pending)
  await expect(pending).resolves.toEqual(bindings)
  await expect(resolve()).resolves.toEqual(bindings)
  expect(readResourceBindings).toHaveBeenCalledTimes(2)
  expect(readResourceBindings).toHaveBeenLastCalledWith('/checkout')

  await withBlueprintResourceBindings({workDir}, run)
  const [, [, resolveAgain]] = vi.mocked(withStudioWorkerBindings).mock.calls
  await expect(resolveAgain()).resolves.toEqual(bindings)
  expect(readResourceBindings).toHaveBeenCalledTimes(3)
})
