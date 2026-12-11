import {type StoredWorkspaceSchema} from '@sanity/cli-build/_internal/manifest'
import {studioWorkerTask} from '@sanity/cli-core'
import {createMockOutput} from '@sanity/cli-test/mocks/cli-core/SanityCommand'
import {beforeEach, expect, test, vi} from 'vitest'

import {getSchemas} from '../../../services/schemas.js'
import {listSchemas} from '../listSchemas.js'

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  studioWorkerTask: vi.fn(),
}))
vi.mock('../../../services/schemas.js', () => ({getSchemas: vi.fn()}))

const storedSchema: StoredWorkspaceSchema = {
  _createdAt: '2026-01-01T00:00:00Z',
  _id: '_.schemas.default',
  _type: 'system.schema',
  schema: [],
  version: '2025-05-01',
  workspace: {name: 'default'},
}

beforeEach(() => {
  vi.mocked(studioWorkerTask).mockResolvedValue([
    {dataset: 'production', name: 'renamed', projectId: 'abc123'},
  ])
  vi.mocked(getSchemas).mockImplementation(async (dataset) =>
    dataset === 'production' ? [storedSchema] : [],
  )
})

test('lists a renamed workspace schema with the project and dataset that returned it', async () => {
  const output = createMockOutput()

  await listSchemas({configPath: 'sanity.config.ts', json: false, output, workDir: '.'})

  expect(output.log).toHaveBeenCalledWith(expect.stringContaining('_.schemas.default'))
  expect(output.log).toHaveBeenCalledWith(expect.stringContaining('production'))
  expect(output.log).toHaveBeenCalledWith(expect.stringContaining('abc123'))
})

test('lists both workspace schemas when they share a project and dataset', async () => {
  const output = createMockOutput()
  const secondSchema: StoredWorkspaceSchema = {
    ...storedSchema,
    _id: '_.schemas.secondary',
    workspace: {name: 'secondary'},
  }

  // The worker returns only the first workspace for each project and dataset.
  vi.mocked(studioWorkerTask).mockResolvedValue([
    {dataset: 'production', name: 'default', projectId: 'abc123'},
  ])
  vi.mocked(getSchemas).mockResolvedValueOnce([storedSchema, secondSchema])

  await listSchemas({configPath: 'sanity.config.ts', json: false, output, workDir: '.'})

  expect(output.log).toHaveBeenCalledWith(expect.stringContaining(storedSchema._id))
  expect(output.log).toHaveBeenCalledWith(expect.stringContaining(secondSchema._id))
})

test('prints the original stored schema in JSON output', async () => {
  const output = createMockOutput()

  await listSchemas({configPath: 'sanity.config.ts', json: true, output, workDir: '.'})

  expect(output.logJson).toHaveBeenCalledWith([storedSchema])
})

test('prints a single original stored schema in JSON output when an ID is supplied', async () => {
  const output = createMockOutput()

  await listSchemas({
    configPath: 'sanity.config.ts',
    id: storedSchema._id,
    json: true,
    output,
    workDir: '.',
  })

  expect(output.logJson).toHaveBeenCalledWith(storedSchema)
})
