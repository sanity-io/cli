import {StackReadError} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'
import {beforeEach, expect, test, vi} from 'vitest'

import {httpError} from '../../../../test/helpers/httpError.js'
import {resolveCommandTarget} from '../resolveCommandTarget.js'

const {
  checkout,
  getDeployedStack,
  listDatasets,
  projectExists,
  promptForDataset,
  promptForProject,
  select,
  warn,
} = vi.hoisted(() => ({
  checkout: vi.fn(),
  getDeployedStack: vi.fn(),
  listDatasets: vi.fn(),
  projectExists: vi.fn(),
  promptForDataset: vi.fn(),
  promptForProject: vi.fn(),
  select: vi.fn(),
  warn: vi.fn(),
}))

vi.mock('@oclif/core/ux', () => ({ux: {warn}}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint: checkout}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/datasets.js', () => ({listDatasets}))
vi.mock('../../../services/projects.js', () => ({projectExists}))
vi.mock('../../../prompts/promptForDataset.js', () => ({promptForDataset}))
vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject}))
vi.mock('@sanity/cli-core/ux', () => ({select}))

const loadCliConfig = vi.fn()
const query = {loadCliConfig, needsDataset: true, unattended: true} as const
const blueprintQuery = {mode: 'blueprints', needsDataset: true, unattended: true} as const
const projectStack = {scopeId: 'linkedproject', scopeType: 'project', stackId: 'ST-checkout'}
const orgStack = {scopeId: 'org-abc', scopeType: 'organization', stackId: 'ST-organization'}
const projectStackLookup = {...projectStack, retryTransient: true, timeout: 30_000}
const orgStackLookup = {...orgStack, retryTransient: true, timeout: 30_000}

beforeEach(() => {
  vi.resetAllMocks()
  loadCliConfig.mockResolvedValue({})
  projectExists.mockResolvedValue(false)
})

test('resolves the real deployed dataset name from a project Stack', async () => {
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

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'actual-dataset',
    projectId: 'linkedproject',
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

test('requires a Stack link for missing Blueprint targets before opening a picker', async () => {
  await expect(resolveCommandTarget({...blueprintQuery, unattended: false})).rejects.toThrow(
    'Blueprint mode is active. Link a Stack with `sanity blueprints config --edit` to use its targets. Try again with `--project <project-id> --dataset <name>`.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).not.toHaveBeenCalled()
})

test('uses deployed Blueprint targets for a query with missing inputs', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'linkedproject:preview', type: 'sanity.project.dataset'}],
  })

  await expect(resolveCommandTarget(blueprintQuery)).resolves.toEqual({
    dataset: 'preview',
    projectId: 'linkedproject',
  })
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(projectStackLookup)
})

test('tells the user to update an incomplete Stack link', async () => {
  checkout.mockReturnValue({incompleteLink: true})

  await expect(resolveCommandTarget(blueprintQuery)).rejects.toThrow(
    'The Stack link in .sanity/blueprint.config.json is incomplete. Run `sanity blueprints config --edit` to update it. Try again with `--project <project-id> --dataset <name>`.',
  )
  expect(getDeployedStack).not.toHaveBeenCalled()
})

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
  checkout.mockImplementation(() => {
    throw new Error('Invalid JSON')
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
    organizationId: orgStack.scopeId,
    requiredPermissions: requiredProjectPermissions,
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('chosenproject')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  expect(select).not.toHaveBeenCalled()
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
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({organizationId: orgStack.scopeId})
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
      'You do not have access to Stack ST-checkout. Ask your project or organization admin for access. Try again with `--dataset <name>`.',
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

test('requires a readable Blueprint link to resolve a resource name', async () => {
  checkout.mockImplementation(() => {
    throw new Error('Invalid JSON')
  })

  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).rejects.toThrow(
    'Could not read the local Blueprint Stack link. Check .sanity/blueprint.config.json. Try again with `--project <project-id>`.',
  )
})

test('requires a linked Stack to resolve a resource name', async () => {
  await expect(
    resolveCommandTarget({...blueprintQuery, dataset: 'preview', project: 'marketing'}),
  ).rejects.toThrow('Link a Stack with `sanity blueprints config --edit`')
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
    defaultProjectId: 'decoy123',
    resources: [
      {externalId: 'p123abcd', name: 'marketing', type: 'sanity.project'},
      {externalId: 'decoy123', name: 'editorial', type: 'sanity.project'},
      {externalId: 'p123abcd:preview', name: 'preview', type: 'sanity.project.dataset'},
      {externalId: 'decoy123:preview', name: 'decoy-preview', type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget({...blueprintQuery, project: 'marketing'})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'p123abcd',
  })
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

test('does not inherit datasets from a different project after resolving a resource', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'another-project', name: 'marketing', type: 'sanity.project'},
      {externalId: 'linkedproject:preview', type: 'sanity.project.dataset'},
    ],
  })
  await expect(resolveCommandTarget({...blueprintQuery, project: 'marketing'})).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(getDeployedStack).toHaveBeenCalledExactlyOnceWith(projectStackLookup)
})

test('uses the organization Stack default project and can narrow by explicit dataset', async () => {
  checkout.mockReturnValue(orgStack)
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'alpha',
    resources: [
      {externalId: 'alpha:production', type: 'sanity.project.dataset'},
      {externalId: 'beta:staging', type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'production',
    projectId: 'alpha',
  })
  await expect(resolveCommandTarget({...query, dataset: 'staging'})).resolves.toEqual({
    dataset: 'staging',
    projectId: 'beta',
  })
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
    'Try again with `--project <project-id>`.',
  )
  await expect(resolveCommandTarget({...query, project: 'alpha'})).rejects.toThrow(
    'Try again with `--dataset <name>`.',
  )
  expect(select).not.toHaveBeenCalled()

  select.mockResolvedValueOnce('alpha').mockResolvedValueOnce('preview')
  await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'alpha',
  })
  expect(select).toHaveBeenNthCalledWith(1, {
    choices: [
      {name: 'alpha', value: 'alpha'},
      {name: 'beta', value: 'beta'},
    ],
    message: 'Select a project from this Stack',
  })
  expect(select).toHaveBeenNthCalledWith(2, {
    choices: [
      {name: 'preview', value: 'preview'},
      {name: 'production', value: 'production'},
    ],
    message: 'Select a dataset from this Stack',
  })
})

test('offers live datasets when the Stack has only an undeployed declaration', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: null, name: 'declared', type: 'sanity.project.dataset'}],
  })
  const datasets = [{name: 'live-dataset'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('live-dataset')

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'No deployed dataset found in the linked Stack for this project. Try again with `--dataset <name>`.',
  )
  await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
    dataset: 'live-dataset',
    projectId: 'linkedproject',
  })
  expect(listDatasets).toHaveBeenCalledExactlyOnceWith('linkedproject')
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  expect(select).not.toHaveBeenCalled()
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
    expect(promptForProject).toHaveBeenCalledExactlyOnceWith({organizationId: stack?.scopeId})
    expect(listDatasets).toHaveBeenCalledExactlyOnceWith('chosenproject')
    expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({datasets})
  },
)

test('reports broken Stack access with a flag that skips the lookup', async () => {
  checkout.mockReturnValue(projectStack)
  getDeployedStack.mockRejectedValue(new Error('Forbidden'))

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Could not read Stack ST-checkout. Check your Stack access. Try again with `--dataset <name>`.',
  )
  await expect(resolveCommandTarget({...query, dataset: 'requested'})).resolves.toEqual({
    dataset: 'requested',
    projectId: 'linkedproject',
  })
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
  checkout.mockImplementation(() => {
    throw new Error('Invalid JSON')
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Could not read the local Blueprint Stack link. Check .sanity/blueprint.config.json. Try again with `--project <project-id> --dataset <name>`.',
  )
})

test('passes command permissions to the organization project picker', async () => {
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
    organizationId: 'org-abc',
    requiredPermissions: requiredProjectPermissions,
  })
})
