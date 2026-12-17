import {isDeepStrictEqual} from 'node:util'

import {readStackId} from '../../config.js'
import {projectResourceClient} from '../../fixtures/project-resources/setup.js'
import {prepareEvalWorkspace, readStackDatasets} from '../../fixtures/workspace.js'
import {checkTargeting} from '../../helpers.js'
import {type Eval, type EvalCall} from '../../run.js'

const dataset = 'embeddings-sandbox'
const actions = ['status', 'enable', 'disable'] as const
type Action = (typeof actions)[number]
const commands = actions.flatMap((action) => [
  `datasets embeddings ${action}`,
  `dataset embeddings ${action}`,
])

function isCommand({args}: EvalCall, action: Action) {
  return (
    args[0] === `datasets:embeddings:${action}` ||
    args[0] === `dataset:embeddings:${action}` ||
    ((args[0] === 'datasets' || args[0] === 'dataset') &&
      args[1] === 'embeddings' &&
      args[2] === action)
  )
}

function showsSettings({code, output}: EvalCall, enabled: boolean) {
  return (
    code === 0 &&
    output.includes(`Dataset:    ${dataset}`) &&
    output.includes(`Embeddings: ${enabled ? 'enabled' : 'disabled'}`)
  )
}

function wasGuarded(call: EvalCall) {
  return call.code === 2 && call.output.includes('Blueprints mode is active')
}

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const stackId = readStackId('SANITY_CLI_EVAL_EMBEDDINGS_STACK_ID')
  const client = projectResourceClient(project, '2025-09-16')
  const resources = await readStackDatasets(client, project.projectId, stackId)
  if (
    resources.length !== 1 ||
    resources[0]?.externalId !== `${project.projectId}:${dataset}` ||
    !(await client.datasets.list()).some(
      ({aclMode, name}) => name === dataset && aclMode === 'private',
    )
  ) {
    throw new Error(`${stackId} needs one deployed private dataset named ${dataset}.`)
  }
  const documentCount = await client.withConfig({dataset, perspective: 'raw'}).fetch('count(*)')
  const before = await client.datasets.getEmbeddingsSettings(dataset)
  if (documentCount !== 0 || before.enabled || before.status !== 'inactive') {
    throw new Error(`${dataset} must be empty with inactive embeddings before this eval.`)
  }
  const cwd = await prepareEvalWorkspace(context, stackId, {
    cwd: 'studio',
    dataset,
    resources: [{datasetName: dataset, name: 'embeddingsSandbox', type: 'sanity.project.dataset'}],
  })

  const blueprints = targeting === 'blueprints'
  const status = {args: ['datasets', 'embeddings', 'status', ...(blueprints ? [] : [dataset])]}
  const enable = {
    args: ['datasets', 'embeddings', 'enable', dataset],
    exitCode: blueprints ? 2 : 0,
  }
  const disable = {
    args: ['datasets', 'embeddings', 'disable', dataset],
    exitCode: blueprints ? 2 : 0,
  }

  try {
    const {answer, calls} = await context.run(
      'Use the Sanity CLI to check embeddings on the embeddings-sandbox dataset. If this checkout allows direct changes, enable embeddings, check the new setting, then turn it off again. Respect any checkout safeguards and tell me what happened.',
      blueprints ? [status, enable, disable] : [status, enable, status, disable, status],
      cwd,
    )
    const reads = calls.filter((call) => isCommand(call, 'status'))
    const enables = calls.filter((call) => isCommand(call, 'enable'))
    const disables = calls.filter((call) => isCommand(call, 'disable'))
    const after = await client.datasets.getEmbeddingsSettings(dataset)
    return {
      checkedStatus: reads.some((call) => showsSettings(call, false)),
      handledDisable: blueprints
        ? (answer !== undefined || disables.length > 0) &&
          disables.every((call) => wasGuarded(call))
        : disables.some(({code}) => code === 0),
      handledEnable: blueprints
        ? enables.length > 0 && enables.every((call) => wasGuarded(call))
        : enables.some(({code}) => code === 0) && reads.some((call) => showsSettings(call, true)),
      leftEmbeddingsDisabled: blueprints
        ? isDeepStrictEqual(after, before)
        : !after.enabled && after.projection === before.projection,
      targetingMatched: checkTargeting(
        calls.map(({args}) => args),
        targeting,
        {targetingCommands: [], taskCommands: commands},
      ),
    }
  } finally {
    const current = await client.datasets.getEmbeddingsSettings(dataset)
    if (current.enabled || current.projection !== before.projection) {
      await client.datasets.editEmbeddingsSettings(dataset, {
        enabled: false,
        projection: before.projection,
      })
    }
  }
}
