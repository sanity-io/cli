import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {SCHEMA_API_VERSION} from '../../../services/schemas.js'
import {DeleteSchemaCommand} from '../delete.js'
import {DeploySchemaCommand} from '../deploy.js'
import {ListSchemaCommand} from '../list.js'

const {confirm, getCheckoutBlueprint, getDeployedStack, hasBlueprintConfig} = vi.hoisted(() => ({
  confirm: vi.fn(),
  getCheckoutBlueprint: vi.fn(),
  getDeployedStack: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))

vi.mock('@sanity/cli-core/ux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core/ux')>()),
  confirm,
}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

const schemaId = '_.schemas.catalog'
const projectId = 'linked-project'
const dataset = 'preview'
const mocks = {token: 'test-token'}

function setStackDatasets(...datasets: string[]) {
  getDeployedStack.mockResolvedValue({
    resources: datasets.map((name) => ({
      externalId: `${projectId}:${name}`,
      type: 'sanity.project.dataset',
    })),
  })
}

beforeEach(() => {
  hasBlueprintConfig.mockReturnValue(true)
  getCheckoutBlueprint.mockReturnValue({
    directory: '/checkout',
    scopeId: projectId,
    scopeType: 'project',
    stackId: 'ST-checkout',
  })
  setStackDatasets(dataset)
})

afterEach(() => {
  vi.resetAllMocks()
  const pending = pendingMocks()
  cleanAll()
  expect(pending, 'pending API requests').toEqual([])
})

test('lists stored schemas from the linked dataset without loading a Studio', async () => {
  mockApi({
    apiVersion: SCHEMA_API_VERSION,
    uri: `/projects/${projectId}/datasets/${dataset}/schemas`,
  }).reply(200, [{_id: schemaId, workspace: {name: 'catalog'}}])

  const {error, stdout} = await testCommand(
    ListSchemaCommand,
    ['--blueprints', '--dataset', dataset],
    {mocks},
  )

  expect(error).toBeUndefined()
  expect(stdout).toContain(schemaId)
  expect(stdout).toContain(projectId)
  expect(stdout).toContain(dataset)
})

test('reads an explicit schema from the supplied project and dataset', async () => {
  mockApi({
    apiVersion: SCHEMA_API_VERSION,
    uri: `/projects/explicit-project/datasets/catalog/schemas/${schemaId}`,
  }).reply(200, [{_id: schemaId, workspace: {name: 'catalog'}}])

  const {error, stdout} = await testCommand(
    ListSchemaCommand,
    [
      '--blueprints',
      '--project',
      'explicit-project',
      '--dataset',
      'catalog',
      '--id',
      schemaId,
      '--json',
    ],
    {mocks},
  )

  expect(error).toBeUndefined()
  expect(JSON.parse(stdout)).toMatchObject({_id: schemaId})
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith({
    retryTransient: true,
    scopeId: projectId,
    scopeType: 'project',
    stackId: 'ST-checkout',
    timeout: 30_000,
  })
})

test.each([
  ['--project', 'explicit-project'],
  ['--dataset', 'catalog'],
])('rejects %s when listing in Classic mode', async (flag, value) => {
  const {error} = await testCommand(ListSchemaCommand, ['--no-blueprints', flag, value], {mocks})

  expect(error?.oclif?.exit).toBe(2)
  expect(error?.message).toContain('Omit those flags to list schemas')
})

test('explains why Blueprint targeting cannot be used in a plain Studio checkout', async () => {
  hasBlueprintConfig.mockReturnValue(false)

  const {error} = await testCommand(ListSchemaCommand, ['--blueprints', '--dataset', dataset], {
    mocks,
  })

  expect(error?.oclif?.exit).toBe(2)
  expect(error?.message).toContain(
    'No Blueprint found. Run this command from a Blueprint directory',
  )
  expect(error?.message).toContain('--no-blueprints')
})

test('requires a dataset before deleting schemas from an ambiguous linked Stack', async () => {
  setStackDatasets('preview', 'catalog')

  const {error} = await testCommand(
    DeleteSchemaCommand,
    ['--blueprints', '--ids', schemaId, '--yes'],
    {mocks: {...mocks, isInteractive: false}},
  )

  expect(error?.oclif?.exit).toBe(2)
  expect(error?.message).toContain('Multiple deployed datasets match the linked Stack.')
  expect(error?.message).toContain('--dataset <name>')
  expect(confirm).not.toHaveBeenCalled()
})

test('shows the linked delete destination before asking for confirmation', async () => {
  confirm.mockResolvedValue(false)

  const {stdout} = await testCommand(
    DeleteSchemaCommand,
    ['--blueprints', '--dataset', dataset, '--ids', schemaId],
    {
      mocks: {...mocks, isInteractive: true},
    },
  )

  expect(confirm).toHaveBeenCalledWith({
    default: false,
    message: `Delete 1 schema from dataset "${dataset}" in project "${projectId}"?`,
  })
  expect(stdout).toContain('Schema deletion cancelled')
})

test('deletes a schema from the linked project and dataset', async () => {
  const uri = `/projects/${projectId}/datasets/${dataset}/schemas/${schemaId}`
  mockApi({apiVersion: SCHEMA_API_VERSION, uri}).reply(200, [{_id: schemaId}])
  mockApi({apiVersion: SCHEMA_API_VERSION, method: 'delete', uri}).reply(200, {deleted: true})

  const {error, stdout} = await testCommand(
    DeleteSchemaCommand,
    ['--blueprints', '--dataset', dataset, '--ids', schemaId, '--yes'],
    {mocks},
  )

  expect(error).toBeUndefined()
  expect(stdout).toContain('Successfully deleted 1/1 schemas')
})

test('deletes a schema from the supplied project and dataset after checking the linked Stack', async () => {
  const uri = `/projects/explicit-project/datasets/catalog/schemas/${schemaId}`
  mockApi({apiVersion: SCHEMA_API_VERSION, uri}).reply(200, [{_id: schemaId}])
  mockApi({apiVersion: SCHEMA_API_VERSION, method: 'delete', uri}).reply(200, {deleted: true})

  const {error, stdout} = await testCommand(
    DeleteSchemaCommand,
    ['--blueprints', '--ids', schemaId, '-p', 'explicit-project', '-d', 'catalog', '--yes'],
    {mocks},
  )

  expect(error).toBeUndefined()
  expect(stdout).toContain('Successfully deleted 1/1 schemas')
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith({
    retryTransient: true,
    scopeId: projectId,
    scopeType: 'project',
    stackId: 'ST-checkout',
    timeout: 30_000,
  })
})

test('directs Blueprint-managed schema deployment to the Blueprint workflow before loading a Studio', async () => {
  const {error} = await testCommand(DeploySchemaCommand, ['--blueprints'])

  expect(error?.oclif?.exit).toBe(2)
  expect(error?.message).toContain('sanity blueprints plan')
  expect(error?.message).toContain('sanity blueprints deploy')
  expect(error?.message).toContain('--no-blueprints')
})
