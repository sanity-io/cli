import {mkdir, writeFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

import {createClient, type SanityClient} from '@sanity/client'
import {z} from 'zod'

import {type EvalProjectConfig, targetingFlags, type TargetingMode} from '../../config.js'
import {
  type DatasetDocument,
  type DatasetEval,
  type DatasetSnapshot,
  type Document,
} from '../../evals/datasets.evals.js'

const stackSchema = z.object({
  resources: z.array(
    z.object({externalId: z.string().nullish(), name: z.string(), type: z.string()}),
  ),
})

async function snapshotDataset(client: SanityClient, runId: string) {
  const pageSize = 1000
  const documents: DatasetDocument[] = []
  let lastId = ''
  for (;;) {
    const page = await client.fetch<DatasetDocument[]>(
      `*[_id > $lastId] | order(_id)[0...${pageSize}]{_id, _rev, "fixture": select(cliEvalRun == $runId => @)}`,
      {lastId, runId},
    )
    documents.push(...page)
    const last = page.at(-1)
    if (!last || page.length < pageSize) return documents
    lastId = last._id
  }
}

export async function setupDatasets(
  workspace: string,
  evalCase: DatasetEval,
  {apiUrl, projectId, sanityEnv, token}: EvalProjectConfig,
  stackId: string,
  runId: string,
  targeting: TargetingMode,
) {
  const client = createClient({
    apiHost: apiUrl.origin,
    apiVersion: '2025-02-19',
    perspective: 'raw',
    projectId,
    timeout: 15_000,
    token,
    useCdn: false,
  })
  const stack = stackSchema.parse(
    await client.withConfig({useProjectHostname: false}).request({
      headers: {'x-sanity-scope-id': projectId, 'x-sanity-scope-type': 'project'},
      url: `/blueprints/stacks/${stackId}`,
    }),
  )
  const resources = stack.resources.filter(({type}) => type === 'sanity.project.dataset')
  const datasetNames = Object.keys(evalCase.datasets)
  const datasets: Record<string, string> = {}
  for (const name of datasetNames) {
    const resource = resources.find((item) => item.name === name)
    const [project, dataset] = resource?.externalId?.split(':') ?? []
    if (!dataset || project !== projectId) {
      throw new Error(
        `Stack ${stackId} needs a deployed dataset resource named ${name} in the eval project.`,
      )
    }
    datasets[name] = dataset
  }
  if (
    resources.length !== datasetNames.length ||
    new Set(Object.values(datasets)).size !== datasetNames.length
  ) {
    throw new Error(
      `Stack ${stackId} needs exactly ${datasetNames.length} distinct dataset resources for ${evalCase.name}.`,
    )
  }

  const runDocument = (document: Document) => ({
    ...document,
    ...(document._id ? {_id: `${runId}-${document._id}`} : {}),
    cliEvalRun: runId,
  })
  const snapshot = async (): Promise<DatasetSnapshot> =>
    Object.fromEntries(
      await Promise.all(
        Object.entries(datasets).map(async ([name, dataset]) => [
          name,
          await snapshotDataset(client.withConfig({dataset}), runId),
        ]),
      ),
    )
  const cwd = join(workspace, evalCase.cwd)
  const sample = join(workspace, 'content/sample-articles.ndjson')
  await Promise.all([
    mkdir(cwd, {recursive: true}),
    mkdir(dirname(sample), {recursive: true}),
    mkdir(join(workspace, '.sanity'), {recursive: true}),
  ])
  await Promise.all([
    writeFile(
      sample,
      evalCase.input.map((doc) => JSON.stringify(runDocument(doc))).join('\n') + '\n',
    ),
    writeFile(
      join(workspace, '.sanity/blueprint.config.json'),
      JSON.stringify({projectId, stackId}),
    ),
    writeFile(
      join(workspace, 'sanity.blueprint.json'),
      JSON.stringify({
        resources: Object.entries(datasets).map(([name, datasetName]) => ({
          aclMode: 'private',
          datasetName,
          name,
          type: 'sanity.project.dataset',
        })),
      }),
    ),
  ])
  const reference = [...evalCase.reference(datasets, targeting), targetingFlags[targeting]]
  if (targeting === 'classic') {
    const cliConfig = {api: {dataset: datasets.preview, projectId}}
    await writeFile(
      join(workspace, 'sanity.cli.js'),
      `export default ${JSON.stringify(cliConfig)}\n`,
    )
  }
  for (const [name, docs] of Object.entries(evalCase.datasets)) {
    await client.withConfig({dataset: datasets[name]}).mutate(
      docs.map((document) => ({create: runDocument(document)})),
      {visibility: 'sync'},
    )
  }
  const before = await snapshot()
  for (const [name, docs] of Object.entries(evalCase.datasets)) {
    const taggedIds = new Set(before[name].filter(({fixture}) => fixture).map(({_id}) => _id))
    if (!docs.every(({_id}) => taggedIds.has(`${runId}-${_id}`))) {
      throw new Error(
        `Couldn't verify the starting documents in ${datasets[name]}. Check token permissions and retry.`,
      )
    }
  }
  return {
    allowedDomains: [apiUrl.host, `${projectId}.${apiUrl.host}`],
    cwd,
    env: {
      SANITY_API_HOST: apiUrl.origin,
      SANITY_AUTH_TOKEN: token,
      SANITY_CLI_BLUEPRINTS_ENABLED: 'true',
      SANITY_INTERNAL_ENV: sanityEnv,
    },
    reference,
    async verify() {
      for (let attempt = 0; ; attempt++) {
        const checks = evalCase.check(before, await snapshot())
        if (checks.importedExactly || attempt === 4) return checks
        await delay(750)
      }
    },
  }
}
