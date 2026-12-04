import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {type GraphQLAPIConfig} from '../types.js'

const mockPostMessage = vi.hoisted(() => vi.fn())
const mockDoImport = vi.hoisted(() => vi.fn())
const mockWorkerData = vi.hoisted(() => ({
  value: {} as {cliConfig?: {graphql?: GraphQLAPIConfig[]}; configPath: string},
}))

vi.mock('node:worker_threads', () => ({
  isMainThread: false,
  parentPort: {postMessage: mockPostMessage},
  get workerData() {
    return mockWorkerData.value
  },
}))

vi.mock('@sanity/cli-core', () => ({
  doImport: mockDoImport,
  isStudioConfig: (config: unknown) => typeof config === 'object' && config !== null,
}))

/** A Studio v6 workspace that adds a source next to its own, the way the user configures it. */
const v6WorkspaceWithExtraSource = {
  dataset: 'production',
  name: 'default',
  projectId: 'proj1',
  unstable_sources: [{dataset: 'archive', name: 'archive', projectId: 'proj1'}],
}

async function runWorker(config: unknown, graphql?: GraphQLAPIConfig[]) {
  mockDoImport.mockResolvedValue(config)
  mockWorkerData.value = {cliConfig: {graphql}, configPath: '/studio/sanity.config.ts'}
  await import('../getGraphQLAPIs.worker.js')
  return mockPostMessage.mock.calls[0][0]
}

describe('getGraphQLAPIs.worker', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('resolves an API without `source` to the dataset of the workspace', async () => {
    const apis = await runWorker(v6WorkspaceWithExtraSource, [
      {id: 'production', workspace: 'default'},
      {id: 'archive', source: 'archive', tag: 'archive', workspace: 'default'},
    ])

    expect(apis).toMatchObject([
      {dataset: 'production', id: 'production', projectId: 'proj1'},
      {dataset: 'archive', id: 'archive', projectId: 'proj1', tag: 'archive'},
    ])
  })

  test('resolves a `source` that names the workspace to the dataset of the workspace', async () => {
    const apis = await runWorker(v6WorkspaceWithExtraSource, [
      {id: 'production', source: 'default', workspace: 'default'},
    ])

    expect(apis).toMatchObject([{dataset: 'production', id: 'production', projectId: 'proj1'}])
  })

  test('requires GraphQL API config when a workspace has extra sources', async () => {
    await expect(runWorker(v6WorkspaceWithExtraSource)).rejects.toThrow(
      'Multiple workspaces/sources configured',
    )
    expect(mockPostMessage).not.toHaveBeenCalled()
  })

  test('resolves a workspace without sources to its own dataset', async () => {
    const apis = await runWorker({dataset: 'production', name: 'default', projectId: 'proj1'})

    expect(apis).toEqual([{dataset: 'production', projectId: 'proj1'}])
  })
})
