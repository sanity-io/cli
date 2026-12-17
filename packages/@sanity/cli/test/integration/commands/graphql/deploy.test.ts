import {getCliConfig} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {mockApi, testCommand, testFixture} from '@sanity/cli-test'
import nock, {cleanAll, pendingMocks} from 'nock'
import {afterEach, beforeAll, describe, expect, test, vi} from 'vitest'

import {GraphQLDeployCommand} from '../../../../src/commands/graphql/deploy.js'
import {GRAPHQL_API_VERSION} from '../../../../src/services/graphql.js'

const mockConfirm = vi.hoisted(() => vi.fn())
const mockHasBlueprintConfig = vi.hoisted(() => vi.fn())
const mockResolveCommandTarget = vi.hoisted(() => vi.fn())

vi.mock('../../../../src/actions/targets/resolveCommandTarget.js', () => ({
  resolveCommandTarget: mockResolveCommandTarget,
}))
vi.mock('../../../../src/util/checkoutBlueprint.js', () => ({
  hasBlueprintConfig: mockHasBlueprintConfig,
}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: mockConfirm,
  }
})

describe('#graphql:deploy', {timeout: 60 * 1000}, () => {
  let cwd: string
  let projectId: string
  let dataset: string

  beforeAll(async () => {
    cwd = await testFixture('basic-studio')
    process.chdir(cwd)

    const cliConfig = await getCliConfig(cwd)
    projectId = cliConfig.api?.projectId ?? ''
    dataset = cliConfig.api?.dataset ?? ''
  })

  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending).toEqual([])
  })

  test('successfully deploys GraphQL API with no existing deployment', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(404)

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [],
      validationError: null,
    })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, {
      location: `/v1/graphql/${dataset}/default`,
    })

    const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, [], {
      config: {root: cwd},
    })

    if (error) throw error
    expect(stdout).toContain(`Project: ${projectId}`)
    expect(stdout).toContain(`Dataset: ${dataset}`)
    expect(stdout).toContain('Tag:')
    expect(stdout).toContain('default')
    expect(stdout).toContain('URL:')
    expect(stdout).toContain(
      `https://${projectId}.api.sanity.io/${GRAPHQL_API_VERSION}/graphql/${dataset}/default`,
    )
    expect(stderr).toContain('Deployed!')
  })

  test.each([
    {args: ['--blueprints'], mode: 'Blueprint', targetDataset: 'stack-preview'},
    {
      args: ['--blueprints', '--project', 'target-project', '--dataset', 'explicit-preview'],
      mode: 'explicit Blueprint',
      targetDataset: 'explicit-preview',
    },
    {args: ['--project', 'target-project'], mode: 'Classic', targetDataset: undefined},
  ])('validates and deploys to the $mode target', async ({args, targetDataset}) => {
    const targetProject = 'target-project'
    const target = targetDataset ?? dataset
    const blueprints = args.includes('--blueprints')
    if (blueprints) {
      mockHasBlueprintConfig.mockReturnValueOnce(true)
      mockResolveCommandTarget.mockResolvedValueOnce({dataset: target, projectId: targetProject})
    }
    const uri = `/apis/graphql/${target}/default`
    nock(`https://${targetProject}.api.sanity.io`).head(`/${GRAPHQL_API_VERSION}${uri}`).reply(404)
    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      projectId: targetProject,
      uri: `${uri}/validate`,
    }).reply(200, {breakingChanges: [], dangerousChanges: [], validationError: null})
    mockApi({
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      projectId: targetProject,
      uri,
    }).reply(200, {location: `/v1/graphql/${target}/default`})

    const {error, stdout} = await testCommand(GraphQLDeployCommand, args, {
      config: {root: cwd},
    })

    if (error) throw error
    expect(stdout).toContain(`Project: ${targetProject}`)
    expect(stdout).toContain(`Dataset: ${target}`)
    if (blueprints) {
      expect(stdout).toContain(`Using Blueprint target ${targetProject}/${target}`)
      expect(mockResolveCommandTarget).toHaveBeenCalledWith(
        expect.objectContaining({
          dataset: args.includes('--dataset') ? targetDataset : undefined,
          mode: 'blueprints',
          needsDataset: true,
          project: args.includes('--project') ? targetProject : undefined,
          requiredProjectPermissions: [{grant: 'manage', permission: 'sanity.project.graphql'}],
        }),
      )
    }
  })

  test('handles breaking and dangerous changes with --force flag', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'true',
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [
        {
          description: 'Field "oldField" was removed from object type "Post"',
          type: 'FIELD_REMOVED',
        },
      ],
      dangerousChanges: [
        {
          description: 'Field "count" changed type from "Int" to "String"',
          type: 'FIELD_CHANGED_TYPE',
        },
      ],
      validationError: null,
    })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, {
      location: `/v1/graphql/${dataset}/default`,
    })

    const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, ['--force'])

    if (error) throw error
    expect(stderr).toContain('Dangerous changes. Forced')
    expect(stderr).toContain('Deployed!')
    expect(stdout).toContain(`Project: ${projectId}`)
  })

  test('--playground flag overrides existing config', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'false', // Currently disabled
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [],
      validationError: null,
    })

    // Capture the request body to verify enablePlayground is true when --playground flag is passed
    let capturedBody: {enablePlayground?: boolean; schema?: unknown} | undefined
    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, function (_, requestBody) {
      capturedBody = requestBody as typeof capturedBody
      return {location: `/v1/graphql/${dataset}/default`}
    })

    const {error, stderr} = await testCommand(GraphQLDeployCommand, ['--playground'])

    if (error) throw error
    expect(stderr).toContain('Deployed!')
    expect(capturedBody?.enablePlayground).toBe(true)
  })

  test('prompts for playground in interactive mode for new deployment', async () => {
    mockConfirm.mockResolvedValue(true)

    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(404)

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [],
      validationError: null,
    })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, {
      location: `/v1/graphql/${dataset}/default`,
    })

    const {error, stderr} = await testCommand(GraphQLDeployCommand, [], {
      config: {root: cwd},
      mocks: {isInteractive: true},
    })

    if (error) throw error
    expect(stderr).toContain('Deployed!')
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Do you want to enable a GraphQL playground?',
      }),
    )
  })

  // Note: --with-union-cache is an internal optimization that caches union definitions
  // during schema generation. It doesn't change the output, only performance.
  // This test verifies the flag doesn't break the deploy command.
  test('supports --with-union-cache flag (smoke test)', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(404)

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [],
      validationError: null,
    })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, {
      location: `/v1/graphql/${dataset}/default`,
    })

    const {error, stderr} = await testCommand(GraphQLDeployCommand, ['--with-union-cache'], {
      config: {root: cwd},
    })

    if (error) throw error
    expect(stderr).toContain('Deployed!')
  })

  test('prompts and allows user to decline dangerous changes', async () => {
    mockConfirm.mockResolvedValue(false)

    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'true',
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [
        {
          description: 'Field "oldField" was removed from object type "Post"',
          type: 'FIELD_REMOVED',
        },
      ],
      dangerousChanges: [],
      validationError: null,
    })

    const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, [], {
      mocks: {isInteractive: true},
    })

    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
    expect(stdout).toContain('Found BREAKING changes')
    expect(stdout).toContain('GraphQL deployment cancelled')
    expect(stderr).not.toContain('Deployed!')
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Do you want to deploy a new API despite the dangerous changes?',
      }),
    )
  })

  test('validates without deploying and reports breaking changes (dry-run)', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(404)

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [],
      validationError: null,
    })

    const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, ['--dry-run'])

    if (error) throw error
    expect(stdout).toContain('GraphQL API is valid and has no breaking changes')
    expect(stdout).not.toContain(`Project: ${projectId}`)
    expect(stderr).not.toContain('Deployed!')
  })

  test('reports breaking changes and exits with code 1 (dry-run)', async () => {
    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'true',
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [
        {
          description: 'Field "oldField" was removed from object type "Post"',
          type: 'FIELD_REMOVED',
        },
      ],
      dangerousChanges: [],
      validationError: null,
    })

    const {error, stdout} = await testCommand(GraphQLDeployCommand, ['--dry-run'], {
      config: {root: cwd},
    })

    expect(stdout).toContain('Found BREAKING changes')
    expect(stdout).toContain('Field "oldField" was removed')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('renders dangerousChanges in output', async () => {
    mockConfirm.mockResolvedValue(false)

    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'true',
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [],
      dangerousChanges: [
        {
          description: 'Field "count" changed type from "Int" to "String"',
          type: 'FIELD_CHANGED_TYPE',
        },
        {
          description: 'Enum value "ACTIVE" was added',
          type: 'ENUM_VALUE_ADDED',
        },
      ],
      validationError: null,
    })

    const {error, stdout} = await testCommand(GraphQLDeployCommand, [], {
      mocks: {isInteractive: true},
    })

    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
    expect(stdout).toContain('Found potentially dangerous changes from previous schema')
    expect(stdout).toContain('Field "count" changed type from "Int" to "String"')
    expect(stdout).toContain('Enum value "ACTIVE" was added')
  })

  test('prompts and allows user to accept dangerous changes in interactive mode', async () => {
    mockConfirm.mockResolvedValue(true) // User accepts the dangerous changes

    nock(`https://${projectId}.api.sanity.io`)
      .head(`/${GRAPHQL_API_VERSION}/apis/graphql/${dataset}/default`)
      .reply(200, '', {
        'x-sanity-graphql-generation': 'gen3',
        'x-sanity-graphql-playground': 'true',
      })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'post',
      uri: `/apis/graphql/${dataset}/default/validate`,
    }).reply(200, {
      breakingChanges: [
        {
          description: 'Field "oldField" was removed from object type "Post"',
          type: 'FIELD_REMOVED',
        },
      ],
      dangerousChanges: [],
      validationError: null,
    })

    mockApi({
      apiHost: `https://${projectId}.api.sanity.io`,
      apiVersion: GRAPHQL_API_VERSION,
      method: 'put',
      uri: `/apis/graphql/${dataset}/default`,
    }).reply(200, {
      location: `/v1/graphql/${dataset}/default`,
    })

    const {error, stderr, stdout} = await testCommand(GraphQLDeployCommand, [], {
      mocks: {isInteractive: true},
    })

    if (error) throw error
    expect(stdout).toContain('Found BREAKING changes')
    expect(mockConfirm).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Do you want to deploy a new API despite the dangerous changes?',
      }),
    )
    expect(stderr).toContain('Deployed!')
  })
})
