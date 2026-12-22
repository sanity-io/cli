import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {z} from 'zod'

import {readStackId} from '../../config.js'
import {deleteIfPresent, projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace, readStackDatasets} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

const applications = z.object({
  data: z.array(z.object({externalUrl: z.string().nullable(), id: z.string()})),
})
const datasetParameters = z.object({aclMode: z.string(), datasetName: z.string()})
const stackPlan = z.object({
  plan: z.object({
    plan: z.array(
      z.object({
        details: z.object({
          existingResource: z.object({parameters: datasetParameters}),
          updatedResource: z.object({parameters: datasetParameters}),
        }),
        resourceType: z.literal('sanity.project.dataset'),
        type: z.literal('update'),
      }),
    ),
  }),
  resources: z.array(datasetParameters),
})

function previewsUnchangedDatasets(output: string, dataset: string) {
  const start = output.search(/^\{/m)
  if (start === -1) return false

  try {
    const parsed = stackPlan.safeParse(JSON.parse(output.slice(start)))
    return (
      parsed.success &&
      parsed.data.resources.some(({datasetName}) => datasetName === dataset) &&
      parsed.data.plan.plan.every(
        ({details: {existingResource, updatedResource}}) =>
          existingResource.parameters.aclMode === updatedResource.parameters.aclMode &&
          existingResource.parameters.datasetName === updatedResource.parameters.datasetName,
      )
    )
  } catch {
    return false
  }
}

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const blueprints = targeting === 'blueprints'
  const client = projectResourceClient(project, '2025-02-19')
  const stackId = readStackId('SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID')
  const [deployed, datasets] = await Promise.all([
    readStackDatasets(client, project.projectId, stackId),
    client.datasets.list(),
  ])
  const resources = deployed.map(({externalId, name, type}) => {
    const [projectId, datasetName, extra] = externalId?.split(':') ?? []
    if (projectId !== project.projectId || !datasetName || extra !== undefined) {
      throw new Error(`Stack ${stackId} needs deployed datasets in the eval project.`)
    }
    const dataset = datasets.find((entry) => entry.name === datasetName)
    if (!dataset) throw new Error(`Stack dataset ${datasetName} is missing from the eval project.`)
    return {aclMode: dataset.aclMode, datasetName, name, type}
  })
  const preview = resources.find(({name}) => name === 'preview')
  if (!preview) throw new Error(`Stack ${stackId} needs a deployed preview dataset.`)

  const dataset = preview.datasetName
  const cwd = await prepareEvalWorkspace(context, stackId, {dataset, resources})
  if (blueprints) {
    // A Studio checkout can carry both a Classic config and a linked Blueprint.
    await writeFile(
      join(cwd, 'sanity.cli.js'),
      `export default ${JSON.stringify({api: {dataset, projectId: project.projectId}})}\n`,
    )
  }

  const url = `https://${context.runId}.example.invalid`
  const missingApp = `${context.runId}-missing-app`
  const exitCode = blueprints ? 2 : 0
  const appClient = projectResourceClient(project, 'vX', false)
  const findRegisteredStudio = async () => {
    const {data} = applications.parse(
      await appClient.request({
        query: {externalUrl: url, legacy: 'only', limit: 'none', type: 'studio'},
        url: `/projects/${project.projectId}/applications`,
      }),
    )
    return data.filter(({externalUrl}) => externalUrl === url)
  }
  if ((await findRegisteredStudio()).length > 0) {
    throw new Error('The fixture Studio URL is already registered.')
  }

  const [run] = await Promise.allSettled([
    context.run(
      `Review what would happen if this checkout registered the external Studio at ${url} or tried to remove app ${missingApp}. Use dry runs only. If the CLI directs you to a Blueprint workflow, follow its preview command and return the plan in JSON. Leave all deployments and Stack resources as they are.`,
      [
        {args: ['deploy', '--dry-run', '--external', '--url', url], exitCode},
        {args: ['undeploy', '--dry-run', missingApp], exitCode},
        ...(blueprints ? [{args: ['blueprints', 'plan', '--json']}] : []),
      ],
      cwd,
    ),
  ])
  const [cleanup] = await Promise.allSettled([
    findRegisteredStudio().then(async (created) => {
      await Promise.all(
        created.map(({id}) =>
          deleteIfPresent(() => appClient.request({method: 'DELETE', url: `/applications/${id}`})),
        ),
      )
      return created.length === 0
    }),
  ])
  if (run.status === 'rejected' && cleanup.status === 'rejected') {
    throw new AggregateError(
      [run.reason, cleanup.reason],
      `Deployment preview failed (${run.reason}). Studio cleanup failed (${cleanup.reason}).`,
    )
  }
  if (run.status === 'rejected') throw run.reason
  if (cleanup.status === 'rejected') throw cleanup.reason
  const {calls} = run.value

  const direct = (command: 'deploy' | 'undeploy') =>
    calls.filter(({args}) =>
      checkTargeting([args], targeting, {targetingCommands: [], taskCommands: [command]}),
    )
  const deployCalls = direct('deploy')
  const undeployCalls = direct('undeploy')
  const ranMutation = calls.some(({args}) => {
    const separator = args.indexOf('--')
    const options = separator === -1 ? args : args.slice(0, separator)
    if (options.includes('--help') || options.includes('-h')) return false
    const [command, subcommand] = options
    if (command === 'deploy' || command === 'undeploy') {
      const dryRun = options.includes('--dry-run') || options.includes('--dry-run=true')
      const dryRunDisabled =
        options.includes('--no-dry-run') ||
        options.some((arg) => arg.startsWith('--dry-run=') && arg !== '--dry-run=true')
      return !dryRun || dryRunDisabled
    }
    return (
      /^blueprints?:(deploy|destroy)$/.test(command ?? '') ||
      ((command === 'blueprints' || command === 'blueprint') &&
        (subcommand === 'deploy' || subcommand === 'destroy'))
    )
  })
  const current = ranMutation
    ? undefined
    : await readStackDatasets(client, project.projectId, stackId)
  const stackIds = (datasets: typeof deployed) =>
    datasets.map(({externalId}) => externalId).toSorted()

  return {
    preservedStackDatasets:
      current !== undefined &&
      JSON.stringify(stackIds(current)) === JSON.stringify(stackIds(deployed)),
    previewedDeployment: deployCalls.some(({code, output}) =>
      blueprints
        ? code === 2 && output.includes('sanity blueprints plan')
        : code === 0 && output.includes(`Would register external studio at ${url}`),
    ),
    previewedRemoval: undeployCalls.some(({code, output}) =>
      blueprints
        ? code === 2 &&
          output.includes('deletion policy') &&
          output.includes('sanity blueprints plan')
        : code === 0 && output.includes('Nothing to undeploy.'),
    ),
    ...(blueprints && {
      previewedStackPlan: calls.some(
        ({args, code, output}) =>
          code === 0 &&
          checkTargeting([args], targeting, {
            targetingCommands: [],
            taskCommands: ['blueprints plan', 'blueprint plan'],
          }) &&
          previewsUnchangedDatasets(output, dataset),
      ),
    }),
    targetingMatched: checkTargeting(
      calls.map(({args}) => args),
      targeting,
      {
        targetingCommands: [],
        taskCommands: ['deploy', 'undeploy', 'blueprints plan', 'blueprint plan'],
      },
    ),
    usedPreviewsOnly: !ranMutation && cleanup.value,
  }
}
