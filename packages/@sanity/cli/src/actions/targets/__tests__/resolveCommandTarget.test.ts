import {join} from 'node:path'

import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

import {resolveCommandTarget} from '../resolveCommandTarget.js'

const {
  findLocalTargetSource,
  getDeployedStack,
  listDatasets,
  promptForDataset,
  promptForProject,
  readBlueprintContentTargets,
} = vi.hoisted(() => ({
  findLocalTargetSource: vi.fn(),
  getDeployedStack: vi.fn(),
  listDatasets: vi.fn(),
  promptForDataset: vi.fn(),
  promptForProject: vi.fn(),
  readBlueprintContentTargets: vi.fn(),
}))

vi.mock(import('../findLocalTargetSource.js'), async (importOriginal) => ({
  ...(await importOriginal()),
  findLocalTargetSource,
  readBlueprintContentTargets,
}))
vi.mock('../../../services/blueprints.js', () => ({getDeployedStack}))
vi.mock('../../../services/datasets.js', () => ({listDatasets}))
vi.mock('../../../prompts/promptForDataset.js', () => ({promptForDataset}))
vi.mock('../../../prompts/promptForProject.js', () => ({promptForProject}))

const delay = vi.hoisted(() => vi.fn())
vi.mock('node:timers/promises', () => ({setTimeout: delay}))

const warn = vi.fn()
const query = {needsDataset: true, unattended: true, warn} as const
const projectStack = {
  directory: 'checkout',
  scopeId: 'linkedproject',
  scopeType: 'project',
  stackId: 'ST-checkout',
}
const orgStack = {
  directory: 'checkout',
  scopeId: 'org-abc',
  scopeType: 'organization',
  stackId: 'ST-organization',
}
const cli = {dataset: 'classic', path: 'checkout/sanity.cli.ts', projectId: 'classicproject'}

beforeEach(() => {
  vi.resetAllMocks()
  readBlueprintContentTargets.mockResolvedValue([])
  vi.stubEnv('SANITY_CLI_PROJECT_ID', undefined)
  vi.stubEnv('SANITY_CLI_DATASET', undefined)
})

afterEach(() => {
  vi.unstubAllEnvs()
})

test('lets a project flag override only the project environment value', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  vi.stubEnv('SANITY_CLI_DATASET', ' environment-dataset ')

  await expect(resolveCommandTarget({...query, project: 'flag-project'})).resolves.toEqual({
    dataset: 'environment-dataset',
    projectId: 'flag-project',
  })
  expect(findLocalTargetSource).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('uses a complete environment target without local discovery', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  vi.stubEnv('SANITY_CLI_DATASET', 'environment-dataset')

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'environment-dataset',
    projectId: 'environment-project',
  })
  expect(findLocalTargetSource).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('keeps a CLI dataset default with an environment project', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  findLocalTargetSource.mockResolvedValue({cli})

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'classic',
    projectId: 'environment-project',
  })
})

test('rejects a blank environment dataset unless a dataset flag overrides it', async () => {
  vi.stubEnv('SANITY_CLI_DATASET', ' ')

  await expect(resolveCommandTarget(query)).rejects.toThrow('SANITY_CLI_DATASET cannot be empty.')
  expect(findLocalTargetSource).not.toHaveBeenCalled()

  await expect(
    resolveCommandTarget({...query, dataset: 'flag-dataset', project: 'flag-project'}),
  ).resolves.toEqual({dataset: 'flag-dataset', projectId: 'flag-project'})
})

test('ignores a dataset environment value for a project-only command', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'environment-project')
  vi.stubEnv('SANITY_CLI_DATASET', ' ')

  await expect(resolveCommandTarget({unattended: true, warn})).resolves.toEqual({
    projectId: 'environment-project',
  })
})

test('ignores the host target environment for embedded invocations', async () => {
  vi.stubEnv('SANITY_CLI_PROJECT_ID', 'host-project')
  vi.stubEnv('SANITY_CLI_DATASET', 'host-dataset')

  await expect(runWithCliExecutionContext({}, () => resolveCommandTarget(query))).rejects.toThrow(
    'Try again with `--project <project-id> --dataset <name>`.',
  )
})

test('infers only the deployed project and asks for the dataset in a terminal', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {path: 'checkout/sanity.blueprint.ts'},
    checkout: projectStack,
  })
  getDeployedStack.mockResolvedValue({
    name: 'Preview Stack',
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
  readBlueprintContentTargets.mockResolvedValue([
    {name: 'logical-name', type: 'sanity.project.dataset'},
    {name: 'launch', type: 'sanity.project.dataset'},
  ])
  const datasets = [{name: 'actual-dataset'}, {name: 'ordinary'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('ordinary')

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(listDatasets).not.toHaveBeenCalled()
  await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
    dataset: 'ordinary',
    projectId: 'linkedproject',
  })
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({
    datasets,
    projectId: 'linkedproject',
    stack: {label: 'Preview Stack', values: new Set(['actual-dataset'])},
  })
  expect(readBlueprintContentTargets).toHaveBeenCalledWith('checkout/sanity.blueprint.ts')
  expect(warn).toHaveBeenCalledWith(
    expect.stringContaining('Dataset resources `launch`, `future-dataset` in Stack Preview Stack'),
  )
})

test('retains the CLI dataset when changing the project', async () => {
  findLocalTargetSource.mockResolvedValue({cli})

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'classic',
    projectId: 'classicproject',
  })
  await expect(resolveCommandTarget({...query, project: 'otherproject'})).resolves.toEqual({
    dataset: 'classic',
    projectId: 'otherproject',
  })
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('reports a conflict between a declared content target and identical CLI defaults', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {hasContentTargets: true, path: 'checkout/sanity.blueprint.ts'},
    checkout: projectStack,
    cli: {...cli, projectId: projectStack.scopeId},
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'and the Blueprint in `checkout/sanity.blueprint.ts` both supply project or dataset defaults.',
  )
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('reports a conflict when a dataset removed from the Blueprint is still deployed', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {hasContentTargets: false, path: 'checkout/sanity.blueprint.ts'},
    checkout: projectStack,
    cli: {...cli, projectId: projectStack.scopeId},
  })
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'linkedproject:classic', type: 'sanity.project.dataset'}],
  })

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'both supply project or dataset defaults. Remove the target defaults from the CLI config.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
})

test('uses CLI defaults when neither an unlinked Blueprint nor a linked stack declares content targets', async () => {
  const blueprint = {hasContentTargets: false, path: 'checkout/sanity.blueprint.ts'}
  findLocalTargetSource
    .mockResolvedValueOnce({blueprint, cli})
    .mockResolvedValueOnce({blueprint, checkout: projectStack, cli})
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'linkedproject:classic', type: 'sanity.function.document'}],
  })

  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'classic',
    projectId: 'classicproject',
  })
  expect(getDeployedStack).not.toHaveBeenCalled()
  await expect(resolveCommandTarget(query)).resolves.toEqual({
    dataset: 'classic',
    projectId: 'classicproject',
  })
  expect(getDeployedStack).toHaveBeenCalledTimes(1)
})

test('does not reinstate CLI defaults when the Stack resources cannot be read', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack, cli})
  getDeployedStack.mockRejectedValue(Object.assign(new Error('Forbidden'), {statusCode: 403}))

  await expect(resolveCommandTarget(query)).rejects.toThrow('Project is required.')
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('ST-checkout'))
})

test('reports an unlinked Blueprint in unattended runs and offers accessible targets in a terminal', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {hasContentTargets: true, path: 'checkout/sanity.blueprint.ts'},
  })
  promptForProject.mockResolvedValue('chosen-project')

  await expect(resolveCommandTarget({...query, dataset: 'chosen'})).rejects.toThrow(
    'has no linked Stack. Run `sanity blueprints config --edit` from its directory to link a Stack. Try again with `--project <project-id>`.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
  await expect(
    resolveCommandTarget({...query, dataset: 'chosen', unattended: false}),
  ).resolves.toEqual({dataset: 'chosen', projectId: 'chosen-project'})
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('sanity.blueprint.ts'))
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    includeImplicitMemberships: true,
    requiredPermissions: undefined,
    stack: undefined,
  })
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('reports undeployed content declarations for an accessible Stack without deployed content', async () => {
  const path = 'checkout/sanity.blueprint.ts'
  findLocalTargetSource.mockResolvedValue({blueprint: {path}, checkout: projectStack})
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: null, type: 'sanity.project.dataset'}],
  })
  readBlueprintContentTargets.mockResolvedValue([{name: 'chosen', type: 'sanity.project.dataset'}])
  promptForProject.mockResolvedValue('chosen-project')

  await expect(resolveCommandTarget({...query, dataset: 'chosen'})).rejects.toThrow(
    'Stack ST-checkout has no deployed project or dataset targets.',
  )
  expect(readBlueprintContentTargets).toHaveBeenCalledExactlyOnceWith(path)
  expect(warn).not.toHaveBeenCalled()
  expect(promptForProject).not.toHaveBeenCalled()
  await expect(
    resolveCommandTarget({...query, dataset: 'chosen', unattended: false}),
  ).resolves.toEqual({dataset: 'chosen', projectId: 'chosen-project'})
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('sanity blueprints plan'))
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    includeImplicitMemberships: true,
    requiredPermissions: undefined,
    stack: {label: 'ST-checkout', values: new Set<string>()},
  })
})

test('retains ordinary target selection if optional Blueprint inspection fails', async () => {
  const path = 'checkout/sanity.blueprint.ts'
  findLocalTargetSource.mockResolvedValue({blueprint: {path}, checkout: projectStack})
  getDeployedStack.mockResolvedValue({resources: []})
  readBlueprintContentTargets.mockRejectedValue(new Error('Cannot load the Blueprint.'))

  await expect(resolveCommandTarget(query)).rejects.toThrow('Project is required.')
  expect(warn).toHaveBeenCalledWith('Cannot load the Blueprint.')
})

test('offers all accessible projects when the supplied dataset maps to several stack projects', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: orgStack})
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'alpha',
    resources: [
      {externalId: 'alpha:shared', type: 'sanity.project.dataset'},
      {externalId: 'beta:shared', type: 'sanity.project.dataset'},
    ],
  })
  const requiredProjectPermissions = [
    {grant: 'read', permission: 'sanity.project.datasets'},
  ] as const

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Try again with `--project <project-id> --dataset <name>`.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
  promptForProject.mockResolvedValue('outside-org')

  await expect(
    resolveCommandTarget({
      ...query,
      dataset: 'shared',
      requiredProjectPermissions: [...requiredProjectPermissions],
      unattended: false,
    }),
  ).resolves.toEqual({dataset: 'shared', projectId: 'outside-org'})
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    includeImplicitMemberships: true,
    requiredPermissions: requiredProjectPermissions,
    stack: {label: 'ST-organization', values: new Set(['alpha', 'beta'])},
  })
  expect(listDatasets).not.toHaveBeenCalled()
})

test('uses the sole stack project matching the supplied dataset', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: orgStack})
  getDeployedStack.mockResolvedValue({
    defaultProjectId: 'alpha',
    resources: [
      {externalId: 'alpha:production', type: 'sanity.project.dataset'},
      {externalId: 'beta:staging', type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget({...query, dataset: 'staging'})).resolves.toEqual({
    dataset: 'staging',
    projectId: 'beta',
  })
  expect(promptForProject).not.toHaveBeenCalled()
})

test('requires a project when the only content resource in a project Stack is undeployed', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack})
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: null, name: 'declared', type: 'sanity.project.dataset'}],
  })

  await expect(resolveCommandTarget({unattended: true, warn})).rejects.toThrow(
    'Try again with `--project <project-id>`.',
  )
})

test('uses a unique deployed project for a project-only command', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: orgStack})
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'managed-project', type: 'sanity.project'}],
  })

  await expect(resolveCommandTarget({unattended: true, warn})).resolves.toEqual({
    projectId: 'managed-project',
  })
  expect(promptForProject).not.toHaveBeenCalled()
})

test('uses both explicit flags without consulting either local config or the Stack', async () => {
  await expect(
    resolveCommandTarget({...query, dataset: 'requested', project: 'otherproject'}),
  ).resolves.toEqual({dataset: 'requested', projectId: 'otherproject'})

  expect(findLocalTargetSource).not.toHaveBeenCalled()
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('does not look up the Stack for a different explicit project in a project-scoped checkout', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack})
  await expect(resolveCommandTarget({...query, project: 'otherproject'})).rejects.toThrow(
    'Dataset is required. Try again with `--dataset <name>`.',
  )
  expect(getDeployedStack).not.toHaveBeenCalled()
})

test('requires both flags when running unattended outside any configured checkout', async () => {
  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Project is required. Try again with `--project <project-id> --dataset <name>`.',
  )
  expect(promptForProject).not.toHaveBeenCalled()
  expect(listDatasets).not.toHaveBeenCalled()
})

test.each([undefined, orgStack])(
  'prompts for a project and dataset without deployed or configured targets (%s)',
  async (stack) => {
    findLocalTargetSource.mockResolvedValue({checkout: stack})
    getDeployedStack.mockResolvedValue({resources: []})
    promptForProject.mockResolvedValue('chosenproject')
    const datasets = [{name: 'staging'}, {name: 'production'}]
    listDatasets.mockResolvedValue(datasets)
    promptForDataset.mockResolvedValue('staging')

    await expect(resolveCommandTarget({...query, unattended: false})).resolves.toEqual({
      dataset: 'staging',
      projectId: 'chosenproject',
    })
    expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
      includeImplicitMemberships: true,
      requiredPermissions: undefined,
      stack: stack && {label: stack.stackId, values: new Set()},
    })
    expect(listDatasets).toHaveBeenCalledExactlyOnceWith('chosenproject')
    expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({
      datasets,
      projectId: 'chosenproject',
      stack: undefined,
    })
  },
)

test('reports broken Stack access with a flag that skips the lookup', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack})
  getDeployedStack.mockRejectedValue(new Error('Forbidden'))

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Could not read Stack ST-checkout. Check your Stack access. Try again with `--project <project-id> --dataset <name>`.',
  )
  await expect(
    resolveCommandTarget({...query, dataset: 'requested', project: 'linkedproject'}),
  ).resolves.toEqual({
    dataset: 'requested',
    projectId: 'linkedproject',
  })
  expect(getDeployedStack).toHaveBeenCalledTimes(1)
})

test('reports an unreadable link with flags that bypass the checkout', async () => {
  findLocalTargetSource.mockRejectedValue(
    new Error('Cannot read the Blueprint Stack link at `checkout/.sanity/blueprint.config.json`.'),
  )

  await expect(resolveCommandTarget(query)).rejects.toThrow(
    'Cannot read the Blueprint Stack link at `checkout/.sanity/blueprint.config.json`. Try again with `--project <project-id> --dataset <name>`.',
  )
})

test('warns on denied access and offers datasets only in the supplied project', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {path: 'checkout/sanity.blueprint.ts'},
    checkout: projectStack,
  })
  getDeployedStack.mockRejectedValue(Object.assign(new Error('Forbidden'), {statusCode: 403}))
  const datasets = [{name: 'chosen'}]
  listDatasets.mockResolvedValue(datasets)
  promptForDataset.mockResolvedValue('chosen')
  const options = {...query, project: 'linkedproject'}

  await expect(resolveCommandTarget(options)).rejects.toThrow('Dataset is required.')
  expect(promptForDataset).not.toHaveBeenCalled()
  await expect(resolveCommandTarget({...options, unattended: false})).resolves.toEqual({
    dataset: 'chosen',
    projectId: 'linkedproject',
  })
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('ST-checkout'))
  expect(promptForProject).not.toHaveBeenCalled()
  expect(readBlueprintContentTargets).not.toHaveBeenCalled()
  expect(delay).not.toHaveBeenCalled()
  expect(promptForDataset).toHaveBeenCalledExactlyOnceWith({
    datasets,
    projectId: 'linkedproject',
    stack: undefined,
  })
})

test('offers all accessible projects with no priority group after denied stack access', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: orgStack})
  getDeployedStack.mockRejectedValue(Object.assign(new Error('Forbidden'), {statusCode: 403}))
  promptForProject.mockResolvedValue('organization-member-project')

  await expect(resolveCommandTarget({unattended: false, warn})).resolves.toEqual({
    projectId: 'organization-member-project',
  })
  expect(promptForProject).toHaveBeenCalledExactlyOnceWith({
    includeImplicitMemberships: true,
    requiredPermissions: undefined,
    stack: undefined,
  })
})

test.each([undefined, 'linkedproject'])(
  'reports a missing required stack when the project flag is %s',
  async (project) => {
    findLocalTargetSource.mockResolvedValue({checkout: projectStack})
    getDeployedStack.mockRejectedValue(Object.assign(new Error('Not found'), {statusCode: 404}))

    await expect(resolveCommandTarget({...query, project})).rejects.toThrow(
      `Stack ST-checkout was not found. Update the link in \`${join('checkout', '.sanity', 'blueprint.config.json')}\`.`,
    )
    expect(getDeployedStack).toHaveBeenCalledTimes(1)
    expect(delay).not.toHaveBeenCalled()
  },
)

test.each([
  Object.assign(new Error('Unavailable'), {statusCode: 503}),
  new TypeError('terminated', {
    cause: Object.assign(new Error('other side closed'), {code: 'UND_ERR_SOCKET'}),
  }),
])('retries a transient stack lookup once after 500 ms (%s)', async (error) => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack})
  getDeployedStack
    .mockRejectedValueOnce(error)
    .mockResolvedValue({resources: [{externalId: 'linkedproject', type: 'sanity.project'}]})

  await expect(resolveCommandTarget({...query, dataset: 'chosen'})).resolves.toEqual({
    dataset: 'chosen',
    projectId: 'linkedproject',
  })
  expect(delay).toHaveBeenCalledExactlyOnceWith(500)
  expect(getDeployedStack).toHaveBeenCalledTimes(2)
})

test('fails without prompting when the stack lookup is still unavailable after retrying', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: projectStack})
  getDeployedStack.mockRejectedValue(Object.assign(new Error('Timed out'), {code: 'ETIMEDOUT'}))

  await expect(resolveCommandTarget({...query, unattended: false})).rejects.toThrow(
    'Could not read Stack ST-checkout after retrying.',
  )
  expect(delay).toHaveBeenCalledExactlyOnceWith(500)
  expect(getDeployedStack).toHaveBeenCalledTimes(2)
  expect(promptForProject).not.toHaveBeenCalled()
  expect(warn).not.toHaveBeenCalled()
})

test('reports pending projects while selecting from deployed projects', async () => {
  findLocalTargetSource.mockResolvedValue({checkout: orgStack})
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'live', type: 'sanity.project'},
      {externalId: 'other', type: 'sanity.project'},
      {externalId: null, name: 'future-project', type: 'sanity.project'},
      {externalId: null, name: 'future-dataset', type: 'sanity.project.dataset'},
    ],
  })
  promptForProject.mockResolvedValue('live')

  await expect(resolveCommandTarget({unattended: false, warn})).resolves.toEqual({
    projectId: 'live',
  })
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining(
      'Project resources `future-project` in Stack ST-organization are pending deployment.',
    ),
  )
})

test('skips Blueprint inspection when a supplied dataset and the Stack complete the target', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {path: 'checkout/sanity.blueprint.ts'},
    checkout: projectStack,
  })
  getDeployedStack.mockResolvedValue({
    resources: [{externalId: 'linkedproject', type: 'sanity.project'}],
  })

  await expect(resolveCommandTarget({...query, dataset: 'preview'})).resolves.toEqual({
    dataset: 'preview',
    projectId: 'linkedproject',
  })
  expect(readBlueprintContentTargets).not.toHaveBeenCalled()
})

test('only reports pending datasets with a matching or unknown parent project', async () => {
  findLocalTargetSource.mockResolvedValue({
    blueprint: {path: 'checkout/sanity.blueprint.ts'},
    checkout: orgStack,
  })
  readBlueprintContentTargets.mockResolvedValue([
    {name: 'local-other', project: '$.resources.bravo-project.id', type: 'sanity.project.dataset'},
    {name: 'unassigned', type: 'sanity.project.dataset'},
    {name: 'shared-name', type: 'sanity.project.dataset'},
  ])
  getDeployedStack.mockResolvedValue({
    resources: [
      {externalId: 'alpha', type: 'sanity.project'},
      {externalId: 'bravo', name: 'bravo-project', type: 'sanity.project'},
      {name: 'shared-name', resolvedParameters: {project: 'bravo'}, type: 'sanity.project.dataset'},
      {name: 'planned-alpha', parameters: {project: 'alpha'}, type: 'sanity.project.dataset'},
    ],
  })

  await expect(resolveCommandTarget({...query, project: 'alpha'})).rejects.toThrow(
    'Dataset is required.',
  )
  expect(warn).toHaveBeenCalledExactlyOnceWith(
    expect.stringContaining('Dataset resources `unassigned`, `planned-alpha` in Stack'),
  )
})
