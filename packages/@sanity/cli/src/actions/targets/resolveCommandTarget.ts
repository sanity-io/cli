import {CLIError} from '@oclif/core/errors'
import {ux} from '@oclif/core/ux'
import {StackReadError} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'
import {type CliConfig} from '@sanity/cli-core/config'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {select} from '@sanity/cli-core/ux'

import {promptForDataset} from '../../prompts/promptForDataset.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getDeployedStack} from '../../services/blueprints.js'
import {listDatasets} from '../../services/datasets.js'
import {projectExists} from '../../services/projects.js'
import {type RequiredPermission} from '../../types/grants.js'
import {type CheckoutStack, getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {isTransientStackReadError} from '../../util/isTransientStackReadError.js'
import {describeStackLinkProblem, StackLinkReadError} from '../../util/stackLinkError.js'
import {readDatasetTarget, readProjectTarget} from './targetEnvironment.js'

const projectRetryInput = '--project <project-id>'
const stackReadTimeout = 30_000

interface TargetInputs {
  unattended: boolean

  dataset?: string
  datasetRetryInput?: string
  needsDataset?: boolean
  project?: string
  requiredProjectPermissions?: RequiredPermission[]
}

type TargetOptions = TargetInputs &
  (
    | {loadCliConfig: () => Promise<CliConfig>; mode?: 'classic'}
    | {loadCliConfig?: never; mode: 'blueprints'}
  )

interface CommandTarget {
  projectId: string

  dataset?: string
}

type StackTargets = Awaited<ReturnType<typeof readStackTargets>>

interface TargetContext {
  dataset?: string
  organizationId?: string
  projectId?: string
  projectScopeId?: string
  stack?: StackTargets
}

// An omitted mode keeps the lookup order for commands using the original opt-in.
export function resolveCommandTarget(
  options: TargetOptions & {needsDataset: true},
): Promise<CommandTarget & {dataset: string}>
export function resolveCommandTarget(options: TargetOptions): Promise<CommandTarget>
export async function resolveCommandTarget(options: TargetOptions): Promise<CommandTarget> {
  const environmentProjectId = options.project === undefined ? readProjectTarget() : undefined
  const directDataset = options.needsDataset ? readDatasetTarget(options.dataset) : options.dataset

  if (environmentProjectId && (!options.needsDataset || directDataset)) {
    return {dataset: directDataset, projectId: environmentProjectId}
  }

  const inputs = {
    ...options,
    dataset: directDataset,
    project: options.project ?? environmentProjectId,
  }
  const context = await resolveTargetContext(inputs, Boolean(environmentProjectId))
  const projectId = environmentProjectId ?? (await resolveProject(inputs, context))
  const dataset = await resolveDataset(inputs, context, projectId)
  return {dataset, projectId}
}

async function resolveTargetContext(
  options: TargetOptions,
  projectIsId: boolean,
): Promise<TargetContext> {
  const {dataset, loadCliConfig, mode, needsDataset, project} = options
  const complete = project && (!needsDataset || dataset)
  if (mode !== 'blueprints' && complete) return {}

  if (mode === 'blueprints' && getCliExecutionContext()) {
    if (complete) return {}
    throw targetError(
      'Blueprints mode requires explicit targets in this environment.',
      retryInputs(options, project),
    )
  }

  try {
    const checkout = discoverCheckout(options)
    if (checkout) return await loadStackContext(options, checkout, projectIsId)
  } catch (cause) {
    if (mode !== 'blueprints' || !complete) throw cause
    const verified = await projectExists(project).catch(() => false)
    if (!verified) throw cause
    return {}
  }

  const studio = (await loadCliConfig?.())?.api
  return {dataset: studio?.dataset, projectId: studio?.projectId}
}

async function loadStackContext(
  options: TargetOptions,
  checkout: CheckoutStack,
  projectIsId: boolean,
): Promise<TargetContext> {
  const {dataset, mode, needsDataset, project} = options
  const projectScopeId = checkout.scopeType === 'project' ? checkout.scopeId : undefined
  const organizationId = checkout.scopeType === 'organization' ? checkout.scopeId : undefined
  const context = {organizationId, projectScopeId}

  if (
    project &&
    projectScopeId &&
    project !== projectScopeId &&
    (projectIsId || mode !== 'blueprints')
  ) {
    return context
  }
  if (project && project === projectScopeId && (!needsDataset || dataset)) return context

  const resolveProjectName =
    !projectIsId && mode === 'blueprints' && project && project !== projectScopeId
  const retry = retryInputs(options, resolveProjectName ? undefined : project)
  try {
    return {...context, stack: await readStackTargets(checkout)}
  } catch (cause) {
    const needsTarget = !project || (needsDataset && !dataset)
    const denied = cause instanceof StackReadError && cause.status === 403
    const canPrompt = !options.unattended && needsTarget && denied
    if (canPrompt && (!resolveProjectName || (await projectExists(project).catch(() => false)))) {
      ux.warn(
        `You do not have access to Stack ${checkout.stackId}. Choose the remaining targets from those you can access.`,
      )
      return context
    }
    throw targetError(
      stackReadMessage(checkout.stackId, cause),
      retry,
      cause,
      exitCodes.RUNTIME_ERROR,
    )
  }
}

function discoverCheckout(options: TargetOptions): CheckoutStack | undefined {
  if (options.mode === 'classic') return
  const retry = retryInputs(options, options.mode === 'blueprints' ? undefined : options.project)
  let discovered: ReturnType<typeof getCheckoutBlueprint>
  try {
    discovered = getCheckoutBlueprint()
  } catch (cause) {
    if (!(cause instanceof StackLinkReadError)) throw cause
    throw targetError(cause.message, retry, cause)
  }
  if (!discovered) return
  if ('scopeId' in discovered) return discovered
  if (options.mode === 'blueprints') {
    throw targetError(describeStackLinkProblem(discovered, process.cwd()), retry)
  }
}

async function resolveProject(
  options: TargetOptions,
  {organizationId, projectId, projectScopeId, stack}: TargetContext,
): Promise<string> {
  const {dataset, mode, project, requiredProjectPermissions, unattended} = options
  if (project) {
    if (mode !== 'blueprints' || !stack || project === projectScopeId) return project
    return resolveStackProject(project, stack, retryInputs(options))
  }
  if (projectId) return projectId

  const projects = [...(stack?.projects ?? [])].filter(
    (id) => !projectScopeId || id === projectScopeId,
  )
  const matching = dataset
    ? projects.filter((id) => stack?.datasets.get(id)?.has(dataset))
    : projects
  const selected = await selectStackTarget(
    matching.length > 0 ? matching : projects,
    'project',
    unattended,
    projectRetryInput,
  )
  if (selected) return selected
  if (unattended) {
    const reason = stack ? 'No deployed project found in the linked Stack.' : 'Project is required.'
    throw targetError(reason, retryInputs(options))
  }
  return promptForProject({
    organizationId,
    ...(requiredProjectPermissions ? {requiredPermissions: requiredProjectPermissions} : {}),
  })
}

async function resolveDataset(
  {dataset, datasetRetryInput = '--dataset <name>', needsDataset, unattended}: TargetInputs,
  context: TargetContext,
  projectId: string,
): Promise<string | undefined> {
  if (dataset) return dataset
  if (projectId === context.projectId && context.dataset) return context.dataset
  if (!needsDataset) return

  const stack =
    context.projectScopeId && projectId !== context.projectScopeId ? undefined : context.stack
  const selected = await selectStackTarget(
    [...(stack?.datasets.get(projectId) ?? [])],
    'dataset',
    unattended,
    datasetRetryInput,
  )
  if (selected) return selected
  if (unattended) {
    const reason = stack
      ? 'No deployed dataset found in the linked Stack for this project.'
      : 'Dataset is required.'
    throw targetError(reason, datasetRetryInput)
  }
  const datasets = await listDatasets(projectId)
  if (datasets.length === 0) {
    throw targetError(
      'No datasets found in this project. Create a dataset or choose another project.',
      `${projectRetryInput} ${datasetRetryInput}`,
    )
  }
  return promptForDataset({datasets})
}

async function readStackTargets({scopeId, scopeType, stackId}: CheckoutStack) {
  const stack = await getDeployedStack({
    retryTransient: true,
    scopeId,
    scopeType,
    stackId,
    timeout: stackReadTimeout,
  })
  if (!Array.isArray(stack.resources)) throw new TypeError('Stack resources are missing')

  const projects = new Set<string>()
  const projectResources = new Map<string, string | null | undefined>()
  const datasets = new Map<string, Set<string>>()
  for (const {externalId, name, type} of stack.resources) {
    if (type === 'sanity.project') {
      projectResources.set(name, externalId)
      if (externalId) projects.add(externalId)
    }
    if (type !== 'sanity.project.dataset' || !externalId) continue
    const [projectId, dataset, remainder] = externalId.split(':')
    if (!projectId || !dataset || remainder !== undefined) continue
    if (scopeType === 'project' && projectId !== scopeId) continue
    const names = datasets.get(projectId) ?? new Set<string>()
    names.add(dataset)
    datasets.set(projectId, names)
    projects.add(projectId)
  }
  return {datasets, defaultProjectId: stack.defaultProjectId, projectResources, projects}
}

async function resolveStackProject(
  project: string,
  {defaultProjectId, projectResources, projects}: StackTargets,
  retry: string,
): Promise<string> {
  if (project === defaultProjectId || projects.has(project)) return project
  if (!projectResources.has(project)) return project

  const deployedId = projectResources.get(project)
  try {
    if (await projectExists(project)) return project
  } catch (cause) {
    const resource = deployedId ? ` The Blueprint resource uses project ID "${deployedId}".` : ''
    throw targetError(`Could not verify project ID "${project}".${resource}`, retry, cause)
  }
  if (!deployedId) {
    throw targetError(`Project resource "${project}" has no deployed project ID.`, retry)
  }
  return deployedId
}

function stackReadMessage(stackId: string, cause: unknown): string {
  if (cause instanceof StackReadError) {
    if (cause.status === 401) {
      return `Could not authenticate to read Stack ${stackId}. Run \`sanity login\` or check your token.`
    }
    if (cause.status === 403) {
      return `You do not have access to Stack ${stackId}. Ask your project or organization admin for access.`
    }
    if (cause.status === 404) {
      return `Could not find Stack ${stackId}. The Blueprint Stack link may be stale. Check the link with \`sanity blueprints config --edit\`.`
    }
  }
  if (isTransientStackReadError(cause)) {
    return `Stack ${stackId} is still unavailable after retrying. Wait a moment and retry.`
  }
  return `Could not read Stack ${stackId}. Check your Stack access.`
}

async function selectStackTarget(
  values: string[],
  kind: 'dataset' | 'project',
  unattended: boolean,
  retry: string,
): Promise<string | undefined> {
  if (values.length < 2) return values[0]
  if (unattended) {
    throw targetError(`Multiple deployed ${kind}s match the linked Stack.`, retry)
  }
  return select({
    choices: values.toSorted().map((value) => ({name: value, value})),
    message: `Select a ${kind} from this Stack`,
  })
}

function retryInputs(
  {dataset, datasetRetryInput = '--dataset <name>', needsDataset}: TargetInputs,
  projectId?: string,
): string {
  const inputs = []
  if (!projectId) inputs.push(projectRetryInput)
  if (!dataset && needsDataset) inputs.push(datasetRetryInput)
  return inputs.join(' ')
}

function targetError(
  reason: string,
  retry: string,
  cause?: unknown,
  exit: number = exitCodes.USAGE_ERROR,
): CLIError {
  return new CLIError(new Error(`${reason} Try again with \`${retry}\`.`, {cause}), {exit})
}
