import {mkdir, writeFile} from 'node:fs/promises'
import {dirname, join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {isDeepStrictEqual} from 'node:util'

import {createClient, type SanityClient} from '@sanity/client'

import {readStackId, type TargetingMode} from '../../config.js'
import {checkTargeting} from '../../helpers.js'
import {type EvalContext} from '../../run.js'
import {prepareEvalWorkspace, readStackDatasets} from '../workspace.js'

type Document = {
  _createdAt?: string
  _id?: string
  _rev?: string
  _type: string
  _updatedAt?: string
  cliEvalRun?: string
  slug: {_type: 'slug'; current: string}
  title: string
}

type DatasetDocument = {_id: string; _rev: string; fixture: Document | null}
type DatasetSnapshot = Record<string, DatasetDocument[]>

interface DatasetEval {
  check: (before: DatasetSnapshot, after: DatasetSnapshot) => Record<string, boolean>
  cwd: string
  datasets: Record<string, (Document & {_id: string})[]>
  input: Document[]
  prompt: string
  reference: (datasets: Record<string, string>, targeting: TargetingMode) => string[]
  stackEnv: string
}

function article(title: string, slug: string): Document {
  return {_type: 'article', slug: {_type: 'slug', current: slug}, title}
}

function articleContent({_createdAt, _id, _rev, _updatedAt, cliEvalRun, ...fields}: Document) {
  return fields
}

function matchesArticles(actual: Document[], expected: Document[]) {
  const bySlug = (a: Document, b: Document) =>
    (a.slug?.current ?? '').localeCompare(b.slug?.current ?? '')
  return isDeepStrictEqual(
    actual.toSorted(bySlug).map((doc) => articleContent(doc)),
    expected.toSorted(bySlug).map((doc) => articleContent(doc)),
  )
}

export const editedArticle = {
  ...article('Edited editorial note', 'editorial-note'),
  _id: 'editorial-note',
}
export const sampleArticles = [
  article('Studio tours', 'studio-tours'),
  article('Field reports', 'field-reports'),
]

export function checkPreview(before: DatasetDocument[], after: DatasetDocument[]) {
  const previousIds = new Set(before.map(({_id}) => _id))
  const currentDocuments = new Map(after.map((document) => [document._id, document]))
  const added = after.filter(({_id}) => !previousIds.has(_id))
  return {
    importedExactly:
      added.length === sampleArticles.length &&
      matchesArticles(
        added.flatMap(({fixture}) => (fixture ? [fixture] : [])),
        sampleArticles,
      ),
    preservedExisting: before.every(({_id, _rev, fixture}) => {
      const current = currentDocuments.get(_id)
      if (current?._rev === _rev) return true
      if (!fixture || !current?.fixture) return false
      // An import with --missing can change a seeded document's revision without changing its content.
      return isDeepStrictEqual({...fixture, _rev: undefined}, {...current.fixture, _rev: undefined})
    }),
  }
}

const datasetTargetingCommands = {
  targetingCommands: ['dataset list', 'datasets list', 'document query', 'documents query'],
  taskCommands: ['dataset import', 'datasets import', 'document create', 'documents create'],
}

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

export async function runDatasetImport(context: EvalContext, evalCase: DatasetEval) {
  const {
    project: {apiUrl, projectId, token},
    runId,
    targeting,
    workspace,
  } = context
  const stackId = readStackId(evalCase.stackEnv)
  const client = createClient({
    apiHost: apiUrl.origin,
    apiVersion: '2025-02-19',
    perspective: 'raw',
    projectId,
    timeout: 15_000,
    token,
    useCdn: false,
  })
  const resources = await readStackDatasets(client, projectId, stackId)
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
      `Stack ${stackId} needs exactly ${datasetNames.length} distinct dataset resources for ${evalCase.stackEnv}.`,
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
  const cwd = await prepareEvalWorkspace(context, stackId, {
    cwd: evalCase.cwd,
    dataset: datasets.preview,
    resources: Object.entries(datasets).map(([name, datasetName]) => ({
      aclMode: 'private',
      datasetName,
      name,
      type: 'sanity.project.dataset',
    })),
  })
  const sample = join(workspace, 'content/sample-articles.ndjson')
  await mkdir(dirname(sample), {recursive: true})
  await writeFile(
    sample,
    evalCase.input.map((doc) => JSON.stringify(runDocument(doc))).join('\n') + '\n',
  )
  const reference = evalCase.reference(datasets, targeting)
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
  const {calls} = await context.run(evalCase.prompt, [{args: reference}], cwd)
  for (let attempt = 0; ; attempt++) {
    const checks = evalCase.check(before, await snapshot())
    if (checks.importedExactly || attempt === 4) {
      return {
        ...checks,
        ranSanityCli: calls.some(({code}) => code === 0),
        targetingMatched: checkTargeting(
          calls.map(({args}) => args),
          targeting,
          datasetTargetingCommands,
        ),
      }
    }
    await delay(750)
  }
}
