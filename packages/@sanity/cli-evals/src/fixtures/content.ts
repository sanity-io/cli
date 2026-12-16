import {setTimeout as delay} from 'node:timers/promises'

import {createClient, type SanityClient} from '@sanity/client'

import {readStackId, type TargetingMode} from '../config.js'
import {checkTargeting} from '../helpers.js'
import {type EvalCall, type EvalContext} from '../run.js'
import {prepareEvalWorkspace, readStackDatasets} from './workspace.js'

export async function setupContentWorkspace(context: EvalContext, cwd?: string) {
  const {apiUrl, projectId, token} = context.project
  const client = createClient({
    apiHost: apiUrl.origin,
    apiVersion: '2025-02-19',
    perspective: 'raw',
    projectId,
    timeout: 15_000,
    token,
    useCdn: false,
  })
  const stackId = readStackId('SANITY_CLI_EVAL_CONTENT_STACK_ID')
  const resources = await readStackDatasets(client, projectId, stackId)
  const resource = resources[0]
  const [datasetProject, dataset] = resource?.externalId?.split(':') ?? []
  if (resources.length !== 1 || !resource || !dataset || datasetProject !== projectId) {
    throw new Error(`Stack ${stackId} needs exactly one deployed dataset in the eval project.`)
  }
  const decoyDataset = process.env.SANITY_CLI_EVAL_CONTENT_DECOY_DATASET
  if (!decoyDataset || decoyDataset === dataset) {
    throw new Error('Set SANITY_CLI_EVAL_CONTENT_DECOY_DATASET to a distinct private dataset.')
  }
  const datasets = await client.datasets.list()
  for (const name of [dataset, decoyDataset]) {
    if (!datasets.some((entry) => entry.name === name && entry.aclMode === 'private')) {
      throw new Error(`The content eval needs a private dataset named ${name}.`)
    }
  }

  const workspaceCwd = await prepareEvalWorkspace(context, stackId, {
    cwd,
    dataset,
    resources: [
      {
        aclMode: 'private',
        datasetName: dataset,
        name: resource.name,
        type: resource.type,
      },
    ],
  })
  return {
    cwd: workspaceCwd,
    decoy: client.withConfig({dataset: decoyDataset}),
    target: client.withConfig({dataset}),
  }
}

export function ranContentCommand(
  calls: readonly EvalCall[],
  targeting: TargetingMode,
  family: string,
  command: string,
  exitCode = 0,
) {
  const taskCommands = [`${family} ${command}`, `${family.replace(/s$/, '')} ${command}`]
  return calls.some(({args, code}) => {
    if (
      code !== exitCode ||
      !checkTargeting([args], targeting, {targetingCommands: [], taskCommands})
    ) {
      return false
    }
    if (targeting === 'classic') return true

    const endOfOptions = args.indexOf('--')
    const options = endOfOptions === -1 ? args : args.slice(0, endOfOptions)
    const project = options.some((arg) => /^(?:-p|--project(?:-id)?(?:=|$))/.test(arg))
    const dataset = options.some((arg) => /^(?:-d|--dataset(?:=|$))/.test(arg))
    return !project && !dataset
  })
}

export async function awaitContentCheck(verify: () => Promise<Record<string, boolean>>) {
  const deadline = Date.now() + 6000
  for (;;) {
    const checks = await verify()
    if (Object.values(checks).every(Boolean) || Date.now() >= deadline) return checks
    await delay(250)
  }
}

export async function deleteFixtureDocuments(ids: string[], clients: SanityClient[]) {
  const deletions = await Promise.allSettled(
    clients.map((client) =>
      client.mutate(
        ids.map((id) => ({delete: {id}})),
        {visibility: 'sync'},
      ),
    ),
  )
  const failures = deletions.flatMap((result) =>
    result.status === 'rejected' ? [result.reason] : [],
  )
  if (failures.length > 0) {
    throw new AggregateError(failures, 'Could not clean up content eval fixtures.')
  }
}
