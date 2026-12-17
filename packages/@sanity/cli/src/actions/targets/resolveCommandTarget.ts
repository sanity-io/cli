import {CLIError} from '@oclif/core/errors'
import {StackReadError} from '@sanity/blueprints/resolve'
import {exitCodes} from '@sanity/cli-core'
import {type CliConfig} from '@sanity/cli-core/config'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {select} from '@sanity/cli-core/ux'

import {promptForDataset} from '../../prompts/promptForDataset.js'
import {promptForProject} from '../../prompts/promptForProject.js'
import {getDeployedStack} from '../../services/blueprints.js'
import {listDatasets} from '../../services/datasets.js'
import {type RequiredPermission} from '../../types/grants.js'
import {type CheckoutStack, getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'

const projectRetryInput = '--project <project-id>'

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

// An omitted mode keeps the lookup order for commands using the original opt-in.
export function resolveCommandTarget(
  options: TargetOptions & {needsDataset: true},
): Promise<CommandTarget & {dataset: string}>
export function resolveCommandTarget(options: TargetOptions): Promise<CommandTarget>
export async function resolveCommandTarget({
  dataset: datasetFlag,
  datasetRetryInput = '--dataset <name>',
  loadCliConfig,
  mode,
  needsDataset,
  project: projectFlag,
  requiredProjectPermissions,
  unattended,
}: TargetOptions): Promise<CommandTarget> {
  if (projectFlag && (!needsDataset || datasetFlag)) {
    return {dataset: datasetFlag, projectId: projectFlag}
  }

  const requiredDatasetInput = needsDataset ? datasetRetryInput : undefined
  const explicitRetryInputs = retryInputs(projectFlag, datasetFlag, requiredDatasetInput)

  let discovered: ReturnType<typeof getCheckoutBlueprint>
  if (mode !== 'classic') {
    try {
      discovered = getCheckoutBlueprint()
    } catch (cause) {
      throw targetError(
        'Could not read the local Blueprint Stack link. Check .sanity/blueprint.config.json.',
        explicitRetryInputs,
        cause,
      )
    }
  }

  const checkout = discovered && 'scopeId' in discovered ? discovered : undefined
  if (mode === 'blueprints' && !checkout) {
    if (getCliExecutionContext()) {
      throw targetError(
        'Blueprints mode requires explicit targets in this environment.',
        retryInputs(projectFlag, datasetFlag, requiredDatasetInput),
      )
    }
    const reason = discovered
      ? 'The Stack link in .sanity/blueprint.config.json is incomplete. Run `sanity blueprints config --edit` to update it.'
      : 'Blueprint mode is active. Link a Stack with `sanity blueprints config --edit` to use its targets.'
    throw targetError(reason, explicitRetryInputs)
  }

  const studio = !checkout && loadCliConfig ? (await loadCliConfig()).api : undefined
  const localProject = checkout?.scopeType === 'project' ? checkout.scopeId : studio?.projectId
  let projectId = projectFlag || localProject
  const sameProject = !projectFlag || projectFlag === localProject
  let dataset = datasetFlag || (sameProject ? studio?.dataset : undefined)
  const targetStack = sameProject || checkout?.scopeType === 'organization' ? checkout : undefined

  const stack =
    targetStack && (!projectId || (needsDataset && !dataset))
      ? await readStackTargets(targetStack, retryInputs(projectId, dataset, requiredDatasetInput))
      : undefined

  if (!projectId) {
    const projects = [...(stack?.projects ?? [])]
    const requestedDataset = dataset
    const matching = requestedDataset
      ? projects.filter((id) => stack?.datasets.get(id)?.has(requestedDataset))
      : projects
    const defaultProject = stack?.defaultProjectId ?? undefined
    const useDefaultProject =
      defaultProject && (!dataset || matching.length === 0 || matching.includes(defaultProject))
    projectId = useDefaultProject
      ? defaultProject
      : await selectStackTarget(
          matching.length > 0 ? matching : projects,
          'project',
          unattended,
          projectRetryInput,
        )
    if (!projectId) {
      if (unattended) {
        const reason = stack
          ? 'No deployed project found in the linked Stack.'
          : 'Project is required.'
        throw targetError(reason, retryInputs(projectId, dataset, requiredDatasetInput))
      }
      projectId = await promptForProject({
        organizationId: checkout?.scopeType === 'organization' ? checkout.scopeId : undefined,
        ...(requiredProjectPermissions ? {requiredPermissions: requiredProjectPermissions} : {}),
      })
    }
  }

  if (needsDataset && !dataset) {
    dataset = await selectStackTarget(
      [...(stack?.datasets.get(projectId) ?? [])],
      'dataset',
      unattended,
      datasetRetryInput,
    )
    if (!dataset && unattended) {
      const reason = stack
        ? 'No deployed dataset found in the linked Stack for this project.'
        : 'Dataset is required.'
      throw targetError(reason, datasetRetryInput)
    }
    if (!dataset) {
      const datasets = await listDatasets(projectId)
      if (datasets.length === 0) {
        throw targetError(
          'No datasets found in this project. Create a dataset or choose another project.',
          `${projectRetryInput} ${datasetRetryInput}`,
        )
      }
      dataset = await promptForDataset({datasets})
    }
  }

  return {dataset, projectId}
}

async function readStackTargets({scopeId, scopeType, stackId}: CheckoutStack, retry: string) {
  try {
    const stack = await getDeployedStack({scopeId, scopeType, stackId})
    if (!Array.isArray(stack.resources)) throw new TypeError('Stack resources are missing')

    const projects = new Set<string>()
    const datasets = new Map<string, Set<string>>()
    for (const {externalId, type} of stack.resources) {
      if (!externalId) continue
      if (type === 'sanity.project') projects.add(externalId)
      if (type !== 'sanity.project.dataset') continue
      const [projectId, dataset, remainder] = externalId.split(':')
      if (!projectId || !dataset || remainder !== undefined) continue
      if (scopeType === 'project' && projectId !== scopeId) continue
      const names = datasets.get(projectId) ?? new Set<string>()
      names.add(dataset)
      datasets.set(projectId, names)
      projects.add(projectId)
    }
    return {datasets, defaultProjectId: stack.defaultProjectId, projects}
  } catch (cause) {
    throw targetError(stackReadMessage(stackId, cause), retry, cause)
  }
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
      return `Could not find Stack ${stackId}. Check the link with \`sanity blueprints config --edit\`.`
    }
    if ([429, 500, 502, 503, 504].includes(cause.status)) {
      return `Stack ${stackId} is temporarily unavailable. Wait a moment and retry.`
    }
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
  project: string | undefined,
  dataset: string | undefined,
  datasetInput?: string,
): string {
  const inputs = []
  if (!project) inputs.push(projectRetryInput)
  if (!dataset && datasetInput) inputs.push(datasetInput)
  return inputs.join(' ')
}

function targetError(reason: string, retry: string, cause?: unknown): CLIError {
  return new CLIError(new Error(`${reason} Try again with \`${retry}\`.`, {cause}), {
    exit: exitCodes.USAGE_ERROR,
  })
}
