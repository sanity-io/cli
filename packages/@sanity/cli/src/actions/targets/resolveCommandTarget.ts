import {setTimeout} from 'node:timers/promises'

import {CLIError} from '@oclif/core/errors'
import {type DeployedResource} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {promptForDataset} from '../../prompts/promptForDataset.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getDeployedStack} from '../../services/blueprints.js'
import {listDatasets} from '../../services/datasets.js'
import {type RequiredPermission} from '../../types/grants.js'
import {type CheckoutStack, getStackLinkPath} from '../../util/checkoutBlueprint.js'
import {
  type BlueprintContentTarget,
  findLocalTargetSource,
  readBlueprintContentTargets,
} from './findLocalTargetSource.js'

interface TargetOptions {
  unattended: boolean
  warn: (message: string) => void

  dataset?: string
  needsDataset?: boolean
  project?: string
  requiredProjectPermissions?: RequiredPermission[]
}

interface CommandTarget {
  projectId: string

  dataset?: string
}

// Call only after the command has opted in with --with-blueprints.
// Commands that need a dataset get a complete target or a usage error.
export function resolveCommandTarget(
  options: TargetOptions & {needsDataset: true},
): Promise<CommandTarget & {dataset: string}>
export function resolveCommandTarget(options: TargetOptions): Promise<CommandTarget>
export async function resolveCommandTarget({
  dataset: datasetFlag,
  needsDataset,
  project: projectFlag,
  requiredProjectPermissions,
  unattended,
  warn,
}: TargetOptions): Promise<CommandTarget> {
  const directProject = projectFlag ?? readTargetEnvironment('SANITY_CLI_PROJECT_ID')
  const directDataset =
    datasetFlag ?? (needsDataset ? readTargetEnvironment('SANITY_CLI_DATASET') : undefined)
  if (directProject && (!needsDataset || directDataset)) {
    return {dataset: directDataset, projectId: directProject}
  }

  const flags = retryFlags(directProject, directDataset, needsDataset)
  let local: Awaited<ReturnType<typeof findLocalTargetSource>>
  try {
    local = await findLocalTargetSource()
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not read local target defaults.'
    throw targetError(message, flags, cause)
  }

  const {blueprint, checkout, cli} = local ?? {}
  if (cli && blueprint?.hasContentTargets) {
    throw targetSourceConflict(cli.path, `the Blueprint in \`${blueprint.path}\``, flags)
  }
  const projectMatchesStack =
    checkout?.scopeType !== 'project' || !directProject || checkout.scopeId === directProject
  // A same-directory CLI config can only supply defaults once the Stack's resources are known.
  const linkedTargets =
    checkout && (cli || projectMatchesStack)
      ? await readStackTargets(checkout, flags, warn)
      : undefined
  if (cli && checkout && linkedTargets?.projects.size) {
    throw targetSourceConflict(
      cli.path,
      `Stack ${checkout.stackId} linked in \`${getStackLinkPath(checkout.directory)}\``,
      flags,
    )
  }
  const cliDefaults = !checkout || linkedTargets ? cli : undefined
  let projectId = directProject || cliDefaults?.projectId
  let dataset = directDataset || cliDefaults?.dataset
  const stack = projectMatchesStack ? linkedTargets : undefined

  if (!projectId && stack?.projects.size === 1) {
    projectId = stack.projects.values().next().value
  }
  if (!projectId && dataset && stack) {
    const name = dataset
    const matches = [...stack.datasets].filter(([, datasets]) => datasets.has(name))
    if (matches.length === 1) projectId = matches[0][0]
  }
  if (projectId && (!needsDataset || dataset)) return {dataset, projectId}

  let declaredTargets: BlueprintContentTarget[] = []
  let blueprintIssue: string | undefined
  if (blueprint && !checkout && !cliDefaults) {
    blueprintIssue = `The Blueprint in \`${blueprint.path}\` has no linked Stack. Run \`sanity blueprints config --edit\` from its directory to link a Stack.`
  }
  if (blueprint && checkout && stack && !cliDefaults) {
    try {
      declaredTargets = await readBlueprintContentTargets(blueprint.path)
      if (stack.projects.size === 0 && declaredTargets.length > 0) {
        blueprintIssue = `The Blueprint in \`${blueprint.path}\` declares projects or datasets, but Stack ${checkout.stackId} has no deployed project or dataset targets. Run \`sanity blueprints plan\` from the Blueprint directory to review the changes.`
      }
    } catch (error) {
      warn(
        error instanceof Error
          ? error.message
          : `Cannot load the Blueprint at \`${blueprint.path}\`.`,
      )
    }
  }
  if (stack && !projectId) {
    warnAboutPendingTargets(stack, 'sanity.project', declaredTargets, warn)
  }
  if (blueprintIssue) {
    if (unattended) throw targetError(blueprintIssue, flags)
    warn(`${blueprintIssue} Choose a target you can access to continue.`)
  }

  if (!projectId) {
    if (unattended) {
      throw targetError('Project is required.', retryFlags(projectId, dataset, needsDataset))
    }
    projectId = await promptForProject({
      includeImplicitMemberships: true,
      requiredPermissions: requiredProjectPermissions,
      stack: stack && {label: stack.label, values: stack.projects},
    })
  }

  if (needsDataset && !dataset) {
    if (stack)
      warnAboutPendingTargets(stack, 'sanity.project.dataset', declaredTargets, warn, projectId)
    if (unattended) {
      throw targetError('Dataset is required.', '--dataset <name>')
    }
    const datasets = await listDatasets(projectId)
    if (datasets.length === 0) {
      throw targetError(
        'No datasets found in this project. Create a dataset or choose another project.',
        '--project <project-id> --dataset <name>',
      )
    }
    const stackDatasets = stack?.datasets.get(projectId)
    dataset = await promptForDataset({
      datasets,
      projectId,
      stack: stack && stackDatasets && {label: stack.label, values: stackDatasets},
    })
  }

  return {dataset, projectId}
}

function readTargetEnvironment(name: 'SANITY_CLI_DATASET' | 'SANITY_CLI_PROJECT_ID') {
  if (getCliExecutionContext()) return

  const value = process.env[name]?.trim()
  if (value === '') {
    throw new CLIError(`${name} cannot be empty. Set it to a target value or unset it.`, {
      exit: exitCodes.USAGE_ERROR,
    })
  }
  return value
}

async function readStackTargets(
  checkout: CheckoutStack,
  flags: string,
  warn: TargetOptions['warn'],
) {
  const {scopeId, scopeType, stackId} = checkout
  try {
    const stack = await getStackWithRetry({scopeId, scopeType, stackId})
    if (!Array.isArray(stack.resources)) throw new TypeError('Stack resources are missing')

    const projects = new Set<string>()
    const datasets = new Map<string, Set<string>>()
    for (const {externalId, type} of stack.resources) {
      if (!externalId) continue
      if (type === 'sanity.project' && (scopeType === 'organization' || externalId === scopeId)) {
        projects.add(externalId)
      }
      if (type !== 'sanity.project.dataset') continue
      const [projectId, dataset, remainder] = externalId.split(':')
      if (!projectId || !dataset || remainder !== undefined) continue
      if (scopeType === 'project' && projectId !== scopeId) continue
      const names = datasets.get(projectId) ?? new Set<string>()
      names.add(dataset)
      datasets.set(projectId, names)
      projects.add(projectId)
    }
    return {datasets, label: stack.name || stackId, projects, resources: stack.resources}
  } catch (cause) {
    const {statusCode} = (cause ?? {}) as {statusCode?: number}
    if (statusCode === 403) {
      warn(`Warning: You don't have permission to read resources from Stack ${stackId}.`)
      return
    }
    if (statusCode === 404) {
      const linkPath = getStackLinkPath(checkout.directory)
      throw targetError(
        `Stack ${stackId} was not found. Update the link in \`${linkPath}\`.`,
        flags,
        cause,
      )
    }
    if (isTransientLookupError(cause)) {
      throw targetError(
        `Could not read Stack ${stackId} after retrying. Check your connection or service availability and rerun the command.`,
        flags,
        cause,
      )
    }
    throw targetError(`Could not read Stack ${stackId}. Check your Stack access.`, flags, cause)
  }
}

function warnAboutPendingTargets(
  stack: {label: string; resources: DeployedResource[]},
  targetType: BlueprintContentTarget['type'],
  declared: BlueprintContentTarget[],
  warn: TargetOptions['warn'],
  projectId?: string,
): void {
  const pending = new Map<string, string | undefined>()
  for (const {name, project, type} of declared) {
    if (type === targetType && name) {
      pending.set(name, resolveDatasetProject(project, stack.resources))
    }
  }
  const deployed = new Set<string>()
  for (const {externalId, name, parameters, resolvedParameters, type} of stack.resources) {
    if (type !== targetType || !name) continue
    if (externalId) {
      deployed.add(name)
      continue
    }
    const project = resolveDatasetProject(
      resolvedParameters?.project ??
        resolvedParameters?.projectId ??
        parameters?.project ??
        parameters?.projectId,
      stack.resources,
    )
    pending.set(name, project ?? pending.get(name))
  }
  const names = [...pending]
    .filter(
      ([name, project]) => !deployed.has(name) && (!projectId || !project || project === projectId),
    )
    .map(([name]) => name)
  if (names.length === 0) return

  const kind = targetType === 'sanity.project' ? 'Project' : 'Dataset'
  const resources = names.map((name) => `\`${name}\``).join(', ')
  warn(
    `${kind} resources ${resources} in Stack ${stack.label} are pending deployment. Run \`sanity blueprints plan\` to review the changes.`,
  )
}

function resolveDatasetProject(
  project: unknown,
  resources: DeployedResource[],
): string | undefined {
  if (typeof project !== 'string' || !project) return
  if (!project.startsWith('$.')) return project

  const reference = /^\$\.resources\.(.+)\.id$/.exec(project)
  if (!reference) return
  return (
    resources.find(({name, type}) => type === 'sanity.project' && name === reference[1])
      ?.externalId ?? undefined
  )
}

async function getStackWithRetry(scope: Parameters<typeof getDeployedStack>[0]) {
  try {
    return await getDeployedStack(scope)
  } catch (error) {
    if (!isTransientLookupError(error)) throw error
    await setTimeout(500)
    return getDeployedStack(scope)
  }
}

function isTransientLookupError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const {cause, code, message, name, statusCode} = error as Record<string, unknown>
  if (typeof statusCode === 'number') return statusCode >= 500 || [408, 429].includes(statusCode)
  if (name === 'TimeoutError' || (name === 'TypeError' && message === 'fetch failed')) return true
  // Fetch reports a disconnected socket after headers as a failed body read.
  if (name === 'TypeError' && message === 'terminated') {
    return (
      typeof cause === 'object' &&
      cause !== null &&
      'code' in cause &&
      cause.code === 'UND_ERR_SOCKET'
    )
  }
  return (
    typeof code === 'string' &&
    [
      'EAI_AGAIN',
      'ECONNREFUSED',
      'ECONNRESET',
      'EHOSTUNREACH',
      'ENETUNREACH',
      'ENOTFOUND',
      'ETIMEDOUT',
    ].includes(code)
  )
}

function retryFlags(project?: string, dataset?: string, needsDataset?: boolean): string {
  const flags = []
  if (!project) flags.push('--project <project-id>')
  if (needsDataset && !dataset) flags.push('--dataset <name>')
  return flags.join(' ')
}

function targetError(reason: string, flags: string, cause?: unknown): CLIError {
  return new CLIError(new Error(`${reason} Try again with \`${flags}\`.`, {cause}), {
    exit: exitCodes.USAGE_ERROR,
  })
}

function targetSourceConflict(cliPath: string, blueprint: string, flags: string): CLIError {
  return targetError(
    `The CLI config in \`${cliPath}\` and ${blueprint} both supply project or dataset defaults. Remove the target defaults from the CLI config.`,
    flags,
  )
}
