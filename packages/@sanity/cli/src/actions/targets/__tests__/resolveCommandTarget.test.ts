import {dirname, join} from 'node:path'
import {getSystemErrorMap} from 'node:util'

import {StackReadError} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'
import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {httpError} from '../../../../test/helpers/httpError.js'
import {StackLinkReadError} from '../../../util/stackLinkError.js'
import {resolveCommandTarget} from '../resolveCommandTarget.js'

const {
  checkout,
  getDeployedStack,
  listDatasets,
  projectExists,
  promptForDataset,
  promptForProject,
  warn,
} = vi.hoisted(() => ({
  checkout: vi.fn(),
  getDeployedStack: vi.fn(),
  listDatasets: vi.fn(),
  projectExists: vi.fn(),
  promptForDataset: vi.fn(),
  promptForProject: vi.fn(),
  warn: vi.fn(),
}))

vi.mock('@oclif/core/ux', () => ({ux: {warn}}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint: checkout}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/datasets.js', () => ({listDatasets}))
vi.mock('../../../services/projects.js', () => ({projectExists}))
vi.mock('../../../prompts/promptForDataset.js', () => ({promptForDataset}))
vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject}))

const loadCliConfig = vi.fn()
const query = {loadCliConfig, needsDataset: true, unattended: true} as const
const blueprintQuery = {mode: 'blueprints', needsDataset: true, unattended: true} as const
const projectStack = {scopeId: 'linkedproject', scopeType: 'project', stackId: 'ST-checkout'}
const orgStack = {scopeId: 'org-abc', scopeType: 'organization', stackId: 'ST-organization'}
const projectStackLookup = {...projectStack, retryTransient: true, timeout: 30_000}
const orgStackLookup = {...orgStack, retryTransient: true, timeout: 30_000}

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubEnv('SANITY_CLI_PROJECT_ID', undefined)
  vi.stubEnv('SANITY_CLI_DATASET', undefined)
  loadCliConfig.mockResolvedValue({})
  projectExists.mockResolvedValue(false)
})

afterEach(() => vi.unstubAllEnvs())

test('uses a complete environment target without discovering a Stack', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', ' environment-project ')
  vi.stubEnv('SANITY_CLI_DATASET', ' preview ')

  await expect(resolveCommandTarget(blueprintQuery)).resolves.toEqual({
    dataset: 'preview',
    projectId: 'environment-project',
  })
  expect(checkout).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
  expect(projectExists).not.toHaveBeenCalled()
})

test('keeps the environment dataset when a project flag names a Blueprint resource', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'ignored-project')
  vi.stubEnv('SANITY_CLI_DATASET', 'preview')
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'marketing-id', name: 'marketing', type: 'sanity.project'}],
  })

  await expect(resolveCommandTarget({...blueprintQuery, project: 'marketing'})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'marketing-id',
  })
})

test('selects a missing dataset within the project ID supplied by the environment', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  checkout.mockReturnValue(projectStack)
  listDatasets.mockResolvedValue([{name: 'preview'}])
  promptForDataset.mockResolvedValue('preview')

  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'environment-project',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('environment-project')
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('uses the environment project when Stack access is denied', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))
  const datasets = [{name: 'preview'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('preview')

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toMatchObject({
    message:
      'You do not have access to Stack ST-organization. Ask your project or organization admin for access. Try again with `--dataset <name>`.',
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })

  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'environment-project',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('environment-project')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  expect(promptForProject).not.toHaveBeenCalled()
  expect(projectExists).not.toHaveBeenCalled()
})

test('rejects a blank environment dataset unless its flag overrides it', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  vi.stubEnv('SANITY_CLI_DATASET', ' ')

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toThrow(
    'SANITY_CLI_DATASET cannot be empty',
  )
  await expect(resolveCommandTarget({...blueprintQuery, dataset: 'preview'})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'environment-project',
  })
  await expect(resolveCommandTarget({...blueprintQuery, needsDataset: false})).resolves.toEqual({
    dataset: undefined,
    projectId: 'environment-project',
  })
  expect(checkout).not.toHaveBeenCalled()
})

test('ignores host target variables during an embedded invocation', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'host-project')
  vi.stubEnv('SANITY_CLI_DATASET', 'host-dataset')

  await expect(
    runWithCliExecutionContext({}, () => resolveCommandTarget({...query, mode: 'classic'})),
  ).rejects.toThrow('Project is required')
})

test('prioritizes deployed names among live datasets in the selected project', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {
        externalId: 'linkedproject:actual-dataset',
        name: 'logical-name',
        type: 'sanity.project.dataset',
      },
      {externalId: 'otherproject:dataset', type: 'sanity.project.dataset'},
      {externalId: null, name: 'future-dataset', type: 'sanity.project.dataset'},
    ],
  })

  listDatasets.mockResolvedValue([
    {name: 'other'},
    {name: 'actual-dataset'},
    {name: 'logical-name'},
  ])
  promptForDataset.mockResolvedValue('other')
  await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
    dataset: 'other',
    projectId: 'linkedproject',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('linkedproject')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({
    datasets: [{name: 'actual-dataset'}, {name: 'other'}, {name: 'logical-name'}],
  })
  expect(loadCliConfig).not.toHaveBeenCalled()
  expect(getDeployedStack).toHaveBeenCalledWith(projectStackLookup)
})

test('uses Studio CLI config when no checkout is linked', async () => {
  loadCliConfig.mockResolvedValue({api: {dataset: 'classic', projectId: 'classicproject'}})

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'classic',
    projectId: 'classicproject',
  })
  await expect(resolveCommandTarget({...query, project: 'otherproject'})).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('uses classic defaults after opt-out without reading the Blueprint link', async () => {
  loadCliConfig.mockResolvedValue({api: {dataset: 'classic', projectId: 'classicproject'}})
  checkout.mockImplementation(() => {
    throw new Error('Invalid JSON')
  })

  await expect(resolveCommandTarget({...query, mode: 'classic'})).resolves.toEqual({
    dataset: 'classic',
    projectId: 'classicproject',
  })
  expect(checkout).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('uses the supplied project to choose a dataset in an unlinked Blueprint', async () => {
  listDatasets.mockResolvedValue([{name: 'preview'}])
  promptForDataset.mockResolvedValue('preview')

  await expect(
    resolveCommandTarget({...blueprintQuery, project: 'p123abcd', unattended: false}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'p123abcd'})
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('p123abcd')
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('requires a dataset unattended even when only one is deployed', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'linkedproject:preview', type: 'sanity.project.dataset'}],
  })

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toMatchObject({
    message: 'Dataset is required. Try again with `--dataset <name>`.',
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
  expect(listDatasets).not.toHaveBeenCalled()
  expect(promptForDataset).not.toHaveBeenCalled()
  expect(promptForProject).not.toHaveBeenCalled()
})

test.each([
  {detail: 'a valid `stackId`', missing: ['stackId']},
  {detail: 'a valid scope (`projectId` or `organizationId`)', missing: ['scope']},
  {
    detail: 'a valid `stackId` and a valid scope (`projectId` or `organizationId`)',
    missing: ['stackId', 'scope'],
  },
])(
  'explains what is missing from an incomplete Stack link ($missing)',
  async ({detail, missing}) => {
    const directory = dirname(process.cwd())
    const linkPath = join('..', '.sanity', 'blueprint.config.json')
    checkout.mockReturnValue({directory, incompleteLink: true, missing})

    await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).rejects.toThrow(
      `The Stack link in \`${linkPath}\` needs ${detail}. Run \`sanity blueprints config --edit\` to repair it. Try again with \`--project <project-id> --dataset <name>\`.`,
    )
    expect(getDeployedStack).not.toHaveBeenCalled()
    expect(promptForProject).not.toHaveBeenCalled()
  },
)

test('stops Blueprint targeting when the required Stack cannot be read', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new Error('Forbidden'))

  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).rejects.toThrow(
    'Could not read Stack ST-organization. Check your Stack access.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).not.toHaveBeenCalled()
})

test('verifies a complete explicit ID when the Blueprint link is unreadable', async () => {
  projectExists.mockResolvedValue(true)
  const directory = process.cwd()
  checkout.mockImplementation(() => {
    throw new StackLinkReadError({directory, error: new SyntaxError('Invalid JSON')}, directory)
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'p123abcd'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'p123abcd'})
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('verifies a complete explicit target when the linked Stack is inaccessible', async () => {
  projectExists.mockResolvedValue(true)
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'longer-id'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'longer-id'})
  expect(projectExists).toHaveBeenCalledExactlyOnceWith('longer-id')
})

test('warns and prompts for missing targets when access to the organization Stack is denied', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))
  const requiredProjectPermissions = [
    {grant: 'read', permission: 'sanity.project.datasets'},
  ] as const
  promptForProject.mockResolvedValue('chosenproject')
  const datasets = [{name: 'preview'}, {name: 'production'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('preview')

  await expect(
    resolveCommandTarget({
      ...blueprintQuery,
      requiredProjectPermissions: [...requiredProjectPermissions],
      unattended: false,
    }),
  ).resolves.toEqual({dataset: 'preview', projectId: 'chosenproject'})
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining('You do not have access to Stack ST-organization.'),
  )
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    preferredProjectIds: new Set(),
    requiredPermissions: requiredProjectPermissions,
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('chosenproject')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(orgStackLookup)
})

test('uses an accessible explicit project ID to prompt for only the missing dataset', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))
  projectExists.mockResolvedValue(true)
  listDatasets.mockResolvedValue([{name: 'preview'}])
  promptForDataset.mockResolvedValue('preview')

  await expect(
    resolveCommandTarget({...blueprintQuery, project: 'project1', unattended: false}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'project1'})
  expect(warn).toHaveBeenCalledTimes(1)
  expect(projectExists).toHaveBeenCalledExactlyOnceWith('project1')
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('project1')
  expect(promptForProject).not.toHaveBeenCalled()
})

test('preserves a supplied dataset when denied Stack access requires a project choice', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))
  promptForProject.mockResolvedValue('chosenproject')

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', unattended: false}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'chosenproject'})
  expect(warn).toHaveBeenCalledTimes(1)
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({preferredProjectIds: new Set()})
  expect(listDatasets).not.toHaveBeenCalled()
  expect(promptForDataset).not.toHaveBeenCalled()
})

test('reports denied access before prompting if the explicit project cannot be verified', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))

  await expect(
    resolveCommandTarget({...blueprintQuery, project: 'marketing', unattended: false}),
  ).rejects.toThrow('You do not have access to Stack ST-organization.')
  expect(projectExists).toHaveBeenCalledExactlyOnceWith('marketing')
  expect(listDatasets).not.toHaveBeenCalled()
})

test('gives an unattended command the missing target flags when Stack access is denied', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockRejectedValue(new StackReadError(projectStack.stackId, 403, 'Forbidden'))

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toMatchObject({
    message:
      'You do not have access to Stack ST-checkout. Ask your project or organization admin for access. Try again with `--project <project-id> --dataset <name>`.',
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
  expect(listDatasets).not.toHaveBeenCalled()
  expect(promptForDataset).not.toHaveBeenCalled()
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(projectStackLookup)
})

test.each([false, new Error('Offline')])(
  'preserves the Stack error if project1 cannot be verified (%s)',
  async (result) => {
    checkout.mockReturnValue(orgStack)
    getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))
    if (result instanceof Error) projectExists.mockRejectedValue(result)
    else projectExists.mockResolvedValue(result)
    await expect(
      resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'project1'}),
    ).rejects.toThrow('You do not have access to Stack ST-organization.')
    expect(projectExists).toHaveBeenCalledExactlyOnceWith('project1')
  },
)

test('does not verify an ID when the Stack is required for dataset selection', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new Error('Offline'))
  await expect(resolveCommandTarget({...blueprintQuery, project: 'project1'})).rejects.toThrow(
    'Could not read Stack ST-organization.',
  )
  expect(projectExists).not.toHaveBeenCalled()
})

test('explains how to repair invalid JSON in a parent Stack link', async () => {
  const cwd = process.cwd()
  const linkPath = join('..', '.sanity', 'blueprint.config.json')
  checkout.mockImplementation(() => {
    throw new StackLinkReadError(
      {
        directory: dirname(cwd),
        error: new Error('Unable to parse link', {
          cause: new SyntaxError('Unexpected token in private file content'),
        }),
      },
      cwd,
    )
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).rejects.toMatchObject({
    message: `The Stack link in \`${linkPath}\` contains invalid JSON. Run \`sanity blueprints config --edit\` to repair it. Try again with \`--project <project-id>\`.`,
  })
})

test('uses a complete explicit target in an unlinked Blueprint', async () => {
  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'p123abcd'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'p123abcd'})
  expect(getDeployedStack).not.toHaveBeenCalled()
  expect(projectExists).not.toHaveBeenCalled()
})

test('reports Stack access errors when a resource name and dataset were supplied', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 403, 'Forbidden'))

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).rejects.toThrow('You do not have access to Stack ST-organization.')
})

test('uses the deployed project ID for a resource name before choosing the dataset', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'p123abcd', name: 'marketing', type: 'sanity.project'},
      {externalId: 'decoy123', name: 'editorial', type: 'sanity.project'},
      {externalId: 'p123abcd:preview', name: 'preview', type: 'sanity.project.dataset'},
      {externalId: 'decoy123:preview', name: 'decoy-preview', type: 'sanity.project.dataset'},
    ],
  })

  const datasets = [{name: 'preview'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('preview')
  await expect(
    resolveCommandTarget({...blueprintQuery, project: 'marketing', unattended: false}),
  ).resolves.toEqual({
    dataset: 'preview',
    projectId: 'p123abcd',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('p123abcd')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(orgStackLookup)
  expect(projectExists).toHaveBeenCalledExactlyOnceWith('marketing')
})

test.each([
  {dataset: 'preview', needsDataset: true},
  {dataset: undefined, needsDataset: false},
])(
  'resolves an explicit project resource for a complete target %j',
  async ({dataset, needsDataset}) => {
    checkout.mockReturnValue(orgStack)
    getDeployedStack.mockResolvedValue({
      resources: [
        {externalId: 'p123abcd', name: 'marketing', type: 'sanity.project'},
        {externalId: 'decoy123:preview', name: 'preview', type: 'sanity.project.dataset'},
      ],
    })

    await expect(
      resolveCommandTarget({...blueprintQuery, dataset, needsDataset, project: 'marketing'}),
    ).resolves.toEqual({dataset, projectId: 'p123abcd'})
  },
)

test('matches only project resource names, ignoring display names and dataset resource names', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {
        externalId: 'p123abcd',
        name: 'editorial',
        parameters: {displayName: 'marketing'},
        type: 'sanity.project',
      },
      {externalId: 'p123abcd:preview', name: 'marketing', type: 'sanity.project.dataset'},
    ],
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'marketing'})
  expect(projectExists).not.toHaveBeenCalled()
})

test('reports a project resource that has no deployed ID', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: null, name: 'marketing', type: 'sanity.project'}],
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).rejects.toThrow('Project resource "marketing" has no deployed project ID.')
})

test('prefers a project ID already in the Stack over a matching resource name', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'p123abcd', name: 'decoy123', type: 'sanity.project'},
      {externalId: 'decoy123:preview', name: 'preview', type: 'sanity.project.dataset'},
    ],
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'decoy123'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'decoy123'})
  expect(projectExists).not.toHaveBeenCalled()
})

test('uses an explicit historical default project ID before a matching resource name', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'decoy123',
    resources: [{externalId: 'p123abcd', name: 'decoy123', type: 'sanity.project'}],
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'decoy123'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'decoy123'})
  expect(projectExists).not.toHaveBeenCalled()
})

test('uses an explicit deployed project ID outside the Stack scope before a matching resource name', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'decoy123', name: 'editorial', type: 'sanity.project'},
      {externalId: projectStack.scopeId, name: 'decoy123', type: 'sanity.project'},
    ],
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'decoy123'}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'decoy123'})
  expect(projectExists).not.toHaveBeenCalled()
})

test.each(['project1', 'marketing', 'team_site'])(
  'checks for an existing ID outside the Stack for resource %s',
  async (project) => {
    checkout.mockReturnValue(orgStack)
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'p123abcd', name: project, type: 'sanity.project'}],
    })
    projectExists.mockResolvedValueOnce(true).mockResolvedValueOnce(false)
    const options = {...blueprintQuery, dataset: 'preview', project}

    await expect(resolveCommandTarget(options)).resolves.toEqual({
      dataset: 'preview',
      projectId: project,
    })
    await expect(resolveCommandTarget(options)).resolves.toEqual({
      dataset: 'preview',
      projectId: 'p123abcd',
    })
    expect(projectExists).toHaveBeenCalledTimes(2)
    expect(projectExists).toHaveBeenCalledWith(project)
  },
)

test.each([401, 403, 503])(
  'gives the deployed resource ID when an ambiguous project lookup returns %i',
  async (status) => {
    checkout.mockReturnValue(orgStack)
    getDeployedStack.mockResolvedValue({
      resources: [{externalId: 'p123abcd', name: 'frontend', type: 'sanity.project'}],
    })
    projectExists.mockRejectedValueOnce(httpError(status))

    await expect(
      resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'frontend'}),
    ).rejects.toThrow(
      'Could not verify project ID "frontend". The Blueprint resource uses project ID "p123abcd".',
    )
  },
)

test('uses the linked project ID without looking up an alias', async () => {
  checkout.mockReturnValue(projectStack)
  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: projectStack.scopeId}),
  ).resolves.toEqual({dataset: 'preview', projectId: projectStack.scopeId})
  expect(getDeployedStack).not.toHaveBeenCalled()
  expect(projectExists).not.toHaveBeenCalled()
})

test('resolves an explicit project outside the Stack scope without inheriting datasets', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'another-project', name: 'marketing', type: 'sanity.project'},
      {externalId: 'linkedproject:preview', type: 'sanity.project.dataset'},
    ],
  })
  const options = {...blueprintQuery, project: 'marketing'}
  await expect(resolveCommandTarget({...options, dataset: 'requested'})).resolves.toEqual({
    dataset: 'requested',
    projectId: 'another-project',
  })
  await expect(resolveCommandTarget(options)).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(getDeployedStack).toHaveBeenNthCalledWith(1, projectStackLookup)
  expect(getDeployedStack).toHaveBeenNthCalledWith(2, projectStackLookup)
})

test('requires a project when a historical default competes with another deployed project', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'alpha',
    resources: [
      {externalId: 'alpha:production', type: 'sanity.project.dataset'},
      {externalId: 'beta:staging', type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Multiple deployed projects match the linked Stack. Try again with `--project <project-id> --dataset <name>`.',
  )
  await expect(resolveCommandTarget({...query, dataset: 'staging'})).resolves.toEqual({
    dataset: 'staging',
    projectId: 'beta',
  })
})

test('uses one deployed project in preference to a historical default', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'previous-project',
    resources: [{externalId: 'deployed-project', type: 'sanity.project'}],
  })

  await expect(resolveCommandTarget({...blueprintQuery, needsDataset: false})).resolves.toEqual({
    projectId: 'deployed-project',
  })
})

test('requires or prompts for a project in a Functions-only project Stack', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    defaultProjectId: projectStack.scopeId,
    resources: [
      {externalId: 'fn-example', type: 'sanity.function.document'},
      {externalId: null, type: 'sanity.project.dataset'},
    ],
  })
  const options = {...blueprintQuery, needsDataset: false}

  await expect(resolveCommandTarget(options)).rejects.toThrow(
    'No deployed project found in the linked Stack. Try again with `--project <project-id>`.',
  )
  promptForProject.mockResolvedValue('chosen-project')
  await expect(resolveCommandTarget({...options, unattended: false})).resolves.toEqual({
    projectId: 'chosen-project',
  })
  expect(getDeployedStack).toHaveBeenNthCalledWith(1, projectStackLookup)
  expect(getDeployedStack).toHaveBeenNthCalledWith(2, projectStackLookup)
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({preferredProjectIds: new Set()})
})

test('does not infer a project from a deployed project outside the Stack scope', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'other-project', name: 'editorial', type: 'sanity.project'},
      {externalId: 'fn-example', type: 'sanity.function.document'},
    ],
  })

  await expect(resolveCommandTarget({...blueprintQuery, needsDataset: false})).rejects.toThrow(
    'No deployed project found in the linked Stack. Try again with `--project <project-id>`.',
  )
})

test('asks for a choice among deployed candidates and requires flags unattended', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'alpha:production', type: 'sanity.project.dataset'},
      {externalId: 'alpha:preview', type: 'sanity.project.dataset'},
      {externalId: 'beta:staging', type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Try again with `--project <project-id> --dataset <name>`.',
  )
  await expect(resolveCommandTarget({...query, dataset: 'other'})).rejects.toThrow(
    'Try again with `--project <project-id>`.',
  )
  await expect(resolveCommandTarget({...query, project: 'alpha'})).rejects.toThrow(
    'Try again with `--dataset <name>`.',
  )

  expect(promptForProject).not.toHaveBeenCalled()
  expect(promptForDataset).not.toHaveBeenCalled()
  promptForProject.mockResolvedValue('alpha')
  listDatasets.mockResolvedValue([{name: 'other'}, {name: 'preview'}])
  promptForDataset.mockResolvedValue('preview')
  await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'alpha',
  })
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    preferredProjectIds: new Set(['alpha', 'beta']),
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('alpha')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({
    datasets: [{name: 'preview'}, {name: 'other'}],
  })
})

test('prioritizes Stack projects that deploy the requested dataset', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'alpha:preview', type: 'sanity.project.dataset'},
      {externalId: 'beta:preview', type: 'sanity.project.dataset'},
      {externalId: 'gamma:production', type: 'sanity.project.dataset'},
    ],
  })
  promptForProject.mockResolvedValue('beta')

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', unattended: false}),
  ).resolves.toEqual({dataset: 'preview', projectId: 'beta'})

  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    preferredProjectIds: new Set(['alpha', 'beta']),
  })
  expect(promptForDataset).not.toHaveBeenCalled()
})

test('offers live datasets for an explicit project when the Stack dataset is undeployed', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: null, name: 'declared', type: 'sanity.project.dataset'}],
  })
  const datasets = [{name: 'live-dataset'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('live-dataset')

  const options = {...query, project: projectStack.scopeId}
  await expect(resolveCommandTarget(options)).rejects.toThrow(
    'No deployed dataset found in the linked Stack for this project. Try again with `--dataset <name>`.',
  )
  await expect(resolveCommandTarget({...options, unattended: false})).resolves.toEqual({
    dataset: 'live-dataset',
    projectId: 'linkedproject',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('linkedproject')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
})

test('checks live datasets on the resolved project before reporting an empty project', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'p123abcd', name: 'marketing', type: 'sanity.project'}],
  })
  listDatasets.mockResolvedValue([])

  await expect(
    resolveCommandTarget({...blueprintQuery, project: 'marketing', unattended: false}),
  ).rejects.toThrow('No datasets found in this project.')
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('p123abcd')
  expect(promptForDataset).not.toHaveBeenCalled()
})

test('uses both explicit flags without consulting either local config or the Stack', async () => {
  await expect(
    resolveCommandTarget({...query, dataset: 'requested', project: 'otherproject'}),
  ).resolves.toEqual({dataset: 'requested', projectId: 'otherproject'})

  expect(checkout).not.toHaveBeenCalled()
  expect(loadCliConfig).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('does not look up the Stack for a different explicit project in a project-scoped checkout', async () => {
  checkout.mockReturnValue(projectStack)
  await expect(resolveCommandTarget({...query, project: 'otherproject'})).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('requires both flags when running unattended outside any configured checkout', async () => {
  await expect(resolveCommandTarget(query)).rejects.toMatchObject({
    message: 'Project is required. Try again with `--project <project-id> --dataset <name>`.',
    oclif: {exit: exitCodes.USAGE_ERROR},
  })
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).not.toHaveBeenCalled()
})

test.each([undefined, orgStack])(
  'prompts for a project and dataset without deployed or configured targets (%s)',
  async (stack) => {
    checkout.mockReturnValue(stack)
    getDeployedStack.mockResolvedValue({resources: []})
    promptForProject.mockResolvedValue('chosenproject')
    const datasets = [{name: 'staging'}, {name: 'production'}]
    listDatasets.mockResolvedValue(datasets)
    promptForDataset.mockResolvedValue('staging')

    await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
      dataset: 'staging',
      projectId: 'chosenproject',
    })
    expect(promptForProject).toHaveBeenCalledExactlyOnceWith({preferredProjectIds: new Set()})
    expect(listDatasets).toHaveBeenCalledExactlyOnceWith('chosenproject')
    expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  },
)

test('reports broken Stack access with a flag that skips the lookup', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockRejectedValue(new Error('Forbidden'))

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Could not read Stack ST-checkout. Check your Stack access. Try again with `--project <project-id> --dataset <name>`.',
  )
  await expect(
    resolveCommandTarget({...query, dataset: 'requested', project: 'linkedproject'}),
  ).resolves.toEqual({dataset: 'requested', projectId: 'linkedproject'})
  expect(getDeployedStack).toHaveBeenCalledTimes(1)
})

test.each([
  [401, 'Run `sanity login` or check your token.'],
  [
    404,
    'The Blueprint Stack link may be stale. Check the link with `sanity blueprints config --edit`.',
  ],
  [501, 'Check your Stack access.'],
])('gives recovery guidance for Stack lookup status %i', async (status, guidance) => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, status, 'Failed'))

  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).rejects.toMatchObject({
    message: expect.stringContaining(
      `${guidance} Try again with \`--project <project-id> --dataset <name>\`.`,
    ),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
  expect(promptForProject).not.toHaveBeenCalled()
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(orgStackLookup)
})

test('reports an exhausted transient Stack lookup without prompting', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockRejectedValue(new StackReadError(orgStack.stackId, 503, 'Unavailable'))

  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).rejects.toMatchObject({
    message: expect.stringContaining('Stack ST-organization is still unavailable after retrying.'),
    oclif: {exit: exitCodes.RUNTIME_ERROR},
  })
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(orgStackLookup)
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).not.toHaveBeenCalled()
})

test('reports an unreadable link with flags that bypass the checkout', async () => {
  const directory = process.cwd()
  const linkPath = join('.sanity', 'blueprint.config.json')
  checkout.mockImplementation(() => {
    throw new StackLinkReadError({directory, error: new Error('Read failed')}, directory)
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    `Could not read the local Blueprint Stack link at \`${linkPath}\`. Run \`sanity blueprints config --edit\` to repair it. Try again with \`--project <project-id> --dataset <name>\`.`,
  )
})

test('preserves an unexpected checkout discovery error', async () => {
  const error = new Error('Unexpected checkout discovery failure')
  checkout.mockImplementation(() => {
    throw error
  })

  await expect(resolveCommandTarget(query)).rejects.toBe(error)
})

test('reports a filesystem read error without exposing the original message', async () => {
  const directory = process.cwd()
  const linkPath = join('.sanity', 'blueprint.config.json')
  const errno = [...getSystemErrorMap()].find(([, [code]]) => code === 'EIO')?.[0]
  checkout.mockImplementation(() => {
    const cause = Object.assign(new Error('Private filesystem details'), {code: 'EIO', errno})
    throw new StackLinkReadError(
      {directory, error: new Error('Cannot read link', {cause})},
      directory,
    )
  })

  await expect(resolveCommandTarget(query)).rejects.toMatchObject({
    message: `Could not read the local Blueprint Stack link at \`${linkPath}\`. The filesystem reported "i/o error". Run \`sanity blueprints config --edit\` to repair it. Try again with \`--project <project-id> --dataset <name>\`.`,
  })
})

test.each([
  ['EACCES', 'Check its file permissions.'],
  ['EPERM', 'Check its file permissions.'],
  ['EISDIR', 'Move the directory to another path.'],
])('shows how to fix a Stack link with read error %s', async (code, guidance) => {
  const directory = process.cwd()
  checkout.mockImplementation(() => {
    const cause = Object.assign(new Error('Private filesystem details'), {code})
    throw new StackLinkReadError(
      {directory, error: new Error('Cannot read link', {cause})},
      directory,
    )
  })

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toThrow(
    `${guidance} Run \`sanity blueprints config --edit\` to repair it.`,
  )
})

test('keeps command permissions when offering projects across organizations', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({resources: []})
  promptForProject.mockResolvedValue('selected')
  const requiredProjectPermissions = [
    {grant: 'delete', permission: 'sanity.project.datasets'},
  ] as const

  await expect(
    resolveCommandTarget({
      loadCliConfig,
      requiredProjectPermissions: [...requiredProjectPermissions],
      unattended: false,
    }),
  ).resolves.toEqual({projectId: 'selected'})
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    preferredProjectIds: new Set(),
    requiredPermissions: requiredProjectPermissions,
  })
})
