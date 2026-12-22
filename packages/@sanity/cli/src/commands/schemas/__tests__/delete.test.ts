import {exitCodes} from '@sanity/cli-core'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {SCHEMA_API_VERSION} from '../../../services/schemas.js'
import {DeleteSchemaCommand} from '../delete.js'

const {bindings, getLinkedStudioProjectId, promptForProject, readSchemaWorkspaces} = vi.hoisted(
  () => ({
    bindings: {declared: true},
    getLinkedStudioProjectId: vi.fn(),
    promptForProject: vi.fn(),
    readSchemaWorkspaces: vi.fn(),
  }),
)

vi.mock('../../../actions/projects/getLinkedStudioProjectId.js', () => ({
  getLinkedStudioProjectId,
}))
vi.mock('../../../actions/schema/readSchemaWorkspaces.js', () => ({readSchemaWorkspaces}))
vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject}))
vi.mock('../../../util/withBlueprintResourceBindings.js', () => ({
  withBlueprintResourceBindings: (
    _options: unknown,
    run: (declared: boolean) => Promise<unknown>,
  ) => run(bindings.declared),
}))

const schemaId = '_.schemas.production'
const projectRoot = {
  directory: '/studio',
  path: '/studio/sanity.config.ts',
  type: 'studio' as const,
}
const commandMocks = {
  cliConfig: {api: {dataset: 'production', projectId: 'stale-project'}},
  isInteractive: false,
  projectRoot,
  token: 'test-token',
}

function stubSchemaDelete(projectId: string, dataset: string) {
  const uri = `/projects/${projectId}/datasets/${dataset}/schemas/${schemaId}`
  mockApi({apiVersion: SCHEMA_API_VERSION, uri}).reply(200, [{}])
  mockApi({apiVersion: SCHEMA_API_VERSION, method: 'delete', uri}).reply(200, {deleted: true})
}

beforeEach(() => {
  bindings.declared = true
  readSchemaWorkspaces.mockReset()
  promptForProject.mockReset()
  getLinkedStudioProjectId.mockReset()
})

afterEach(() => {
  const pending = pendingMocks()
  cleanAll()
  expect(pending, 'pending API requests').toEqual([])
})

test('deletes a declared Studio schema in the bound project, not the CLI project', async () => {
  readSchemaWorkspaces.mockResolvedValue([
    {dataset: 'production', name: 'production', projectId: 'bound-project'},
  ])
  stubSchemaDelete('bound-project', 'production')

  const {error, stderr, stdout} = await testCommand(
    DeleteSchemaCommand,
    ['--yes', '--ids', schemaId],
    {mocks: commandMocks},
  )

  expect(error).toBeUndefined()
  expect(stdout).toContain('Successfully deleted 1/1 schemas')
  expect(stderr).toContain('project "bound-project"')
  expect(stderr).toContain('datasets "production"')
  expect(promptForProject).not.toHaveBeenCalled()
  expect(getLinkedStudioProjectId).not.toHaveBeenCalled()
})

test('deletes each declared workspace in its own project', async () => {
  readSchemaWorkspaces.mockResolvedValue([
    {dataset: 'production', name: 'production', projectId: 'project-a'},
    {dataset: 'staging', name: 'staging', projectId: 'project-b'},
  ])
  stubSchemaDelete('project-a', 'production')
  stubSchemaDelete('project-b', 'staging')

  const {error, stderr, stdout} = await testCommand(
    DeleteSchemaCommand,
    ['--yes', '--ids', schemaId],
    {mocks: commandMocks},
  )

  expect(error).toBeUndefined()
  expect(stdout).toContain('Successfully deleted 1/1 schemas')
  expect(stderr).toContain('project "project-a"')
  expect(stderr).toContain('datasets "production"')
  expect(stderr).toContain('project "project-b"')
  expect(stderr).toContain('datasets "staging"')
  expect(promptForProject).not.toHaveBeenCalled()
})

test('limits a declared Studio delete to the project selected with --project', async () => {
  readSchemaWorkspaces.mockResolvedValue([
    {dataset: 'production', name: 'production', projectId: 'project-a'},
    {dataset: 'staging', name: 'staging', projectId: 'project-b'},
  ])
  stubSchemaDelete('project-a', 'production')

  const {error, stderr} = await testCommand(
    DeleteSchemaCommand,
    ['--yes', '--ids', schemaId, '--project', 'project-a'],
    {mocks: commandMocks},
  )

  expect(error).toBeUndefined()
  expect(stderr).toContain('project "project-a"')
  expect(stderr).not.toContain('project "project-b"')
  expect(promptForProject).not.toHaveBeenCalled()
})

test('rejects --project when no declared workspace uses it', async () => {
  readSchemaWorkspaces.mockResolvedValue([
    {dataset: 'production', name: 'production', projectId: 'project-a'},
  ])

  const {error} = await testCommand(
    DeleteSchemaCommand,
    ['--yes', '--ids', schemaId, '--project', 'missing-project', '--dataset', 'production'],
    {mocks: commandMocks},
  )

  expect(error?.message).toContain(
    'No Studio workspace uses project "missing-project" and dataset "production"',
  )
  expect(error?.message).toContain('omit `--project`')
  expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
  expect(promptForProject).not.toHaveBeenCalled()
  expect(getLinkedStudioProjectId).not.toHaveBeenCalled()
})

test('keeps using the CLI project when the Studio is not declared in a Blueprint', async () => {
  bindings.declared = false
  readSchemaWorkspaces.mockResolvedValue([
    {dataset: 'production', name: 'production', projectId: 'bound-project'},
  ])
  stubSchemaDelete('stale-project', 'production')

  const {error, stderr} = await testCommand(DeleteSchemaCommand, ['--yes', '--ids', schemaId], {
    mocks: commandMocks,
  })

  expect(error).toBeUndefined()
  expect(stderr).toContain('project "stale-project"')
  expect(getLinkedStudioProjectId).not.toHaveBeenCalled()
})
