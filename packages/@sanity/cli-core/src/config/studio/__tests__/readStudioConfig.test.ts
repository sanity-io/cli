import {afterEach, describe, expect, test, vi} from 'vitest'
import {z} from 'zod/mini'

import {formatZodIssues, readStudioConfig} from '../readStudioConfig.js'

const mockStudioWorkerTask = vi.hoisted(() => vi.fn())

vi.mock(import('../../../loaders/studio/studioWorkerTask.js'), () => ({
  studioWorkerTask: mockStudioWorkerTask,
}))

const schema = {_original: {name: 'default', types: [{name: 'post', type: 'document'}]}}
const resolvedWorkspace = {
  basePath: '/',
  dataset: 'production',
  name: 'default',
  projectId: 'abc123',
  schema,
  title: 'Default',
}

describe('readStudioConfig', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('accepts Studio v7 workspaces, which have no sources', async () => {
    mockStudioWorkerTask.mockResolvedValue([resolvedWorkspace])

    const config = await readStudioConfig('/studio/sanity.config.ts', {resolvePlugins: true})

    expect(config).toEqual([resolvedWorkspace])
    expect(mockStudioWorkerTask).toHaveBeenCalledWith(expect.any(URL), {
      name: 'studioConfig',
      studioRootPath: '/studio',
      workerData: {configPath: '/studio/sanity.config.ts', resolvePlugins: true},
    })
  })

  test('accepts Studio v6 workspaces with sources', async () => {
    const sources = [
      {dataset: 'production', name: 'default', projectId: 'abc123', schema},
      {dataset: 'archive', name: 'archive', projectId: 'abc123', schema},
    ]
    mockStudioWorkerTask.mockResolvedValue([{...resolvedWorkspace, unstable_sources: sources}])

    const config = await readStudioConfig('/studio/sanity.config.ts', {resolvePlugins: true})

    expect(config[0].unstable_sources).toEqual(sources)
  })

  test('rejects invalid sources from a Studio v6 workspace', async () => {
    mockStudioWorkerTask.mockResolvedValue([
      {...resolvedWorkspace, unstable_sources: [{name: 'archive', projectId: 'abc123', schema}]},
    ])

    await expect(
      readStudioConfig('/studio/sanity.config.ts', {resolvePlugins: true}),
    ).rejects.toThrow(
      /Invalid studio config at \/studio\/sanity\.config\.ts:\n.*"0\.unstable_sources\.0\.dataset"/,
    )
  })

  test('rejects resolved workspaces without a dataset', async () => {
    const {dataset: _dataset, ...withoutDataset} = resolvedWorkspace
    mockStudioWorkerTask.mockResolvedValue([withoutDataset])

    await expect(
      readStudioConfig('/studio/sanity.config.ts', {resolvePlugins: true}),
    ).rejects.toThrow('at "0.dataset"')
  })
})

describe('formatZodIssues', () => {
  test('formats a simple type error', () => {
    const schema = z.object({projectId: z.string()})
    const result = schema.safeParse({projectId: 42})

    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected failure')

    const output = formatZodIssues(result.error.issues)
    expect(output).toContain('projectId')
    expect(output).toContain('Invalid input')
  })

  test('includes path for nested field errors', () => {
    const schema = z.object({api: z.object({projectId: z.string()})})
    const result = schema.safeParse({api: {projectId: 42}})

    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected failure')

    const output = formatZodIssues(result.error.issues)
    expect(output).toContain('api.projectId')
  })

  test('omits path suffix for root-level errors', () => {
    const schema = z.string()
    const result = schema.safeParse(42)

    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected failure')

    const output = formatZodIssues(result.error.issues)
    expect(output).not.toContain(' at "')
  })

  test('recurses into union errors', () => {
    const schema = z.union([z.object({type: z.literal('a')}), z.object({type: z.literal('b')})])
    const result = schema.safeParse({type: 'c'})

    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected failure')

    const output = formatZodIssues(result.error.issues)
    expect(output).toContain('Union option 1')
    expect(output).toContain('Union option 2')
  })

  test('indents nested union errors', () => {
    const schema = z.union([z.object({type: z.literal('a')}), z.object({type: z.literal('b')})])
    const result = schema.safeParse({type: 'c'})

    expect(result.success).toBe(false)
    if (result.success) throw new Error('Expected failure')

    const output = formatZodIssues(result.error.issues, 2)
    const lines = output.split('\n')
    const unionLine = lines.find((l) => l.includes('Union option 1'))
    const detailLine = lines.find((l) => l.includes('- ') && !l.includes('Union option'))

    expect(unionLine).toBeDefined()
    expect(detailLine).toBeDefined()
    // Detail line should be indented more than the union header
    expect(detailLine!.indexOf('-')).toBeGreaterThan(unionLine!.indexOf('U'))
  })
})
