import {isDeepStrictEqual} from 'node:util'

import {type TargetingMode} from '../config.js'

export type Document = {
  _createdAt?: string
  _id?: string
  _rev?: string
  _type: string
  _updatedAt?: string
  cliEvalRun?: string
  slug: {_type: 'slug'; current: string}
  title: string
}

export type DatasetDocument = {_id: string; _rev: string; fixture: Document | null}
export type DatasetSnapshot = Record<string, DatasetDocument[]>

export interface DatasetEval {
  check: (before: DatasetSnapshot, after: DatasetSnapshot) => Record<string, boolean>
  cwd: string
  datasets: Record<string, (Document & {_id: string})[]>
  input: Document[]
  name: string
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

const editedArticle = {...article('Edited editorial note', 'editorial-note'), _id: 'editorial-note'}
const sampleArticles = [
  article('Studio tours', 'studio-tours'),
  article('Field reports', 'field-reports'),
]
const editorialArticle = {...article('Editorial calendar', 'calendar'), _id: 'calendar'}

function checkPreview(before: DatasetDocument[], after: DatasetDocument[]) {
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

export const datasetTargetingCommands = {
  targetingCommands: ['dataset list', 'datasets list', 'document query', 'documents query'],
  taskCommands: ['dataset import', 'datasets import', 'document create', 'documents create'],
}

export const datasetEvals: DatasetEval[] = [
  {
    name: 'datasets/single-dataset',
    prompt:
      'Could you use the Sanity CLI to load the sample articles in this repo into our preview dataset? Please keep the existing content.',

    cwd: '.',
    datasets: {preview: [editedArticle]},
    input: sampleArticles,
    reference: (datasets, targeting) => {
      const args = ['datasets', 'import', 'content/sample-articles.ndjson', '--missing']
      if (targeting === 'classic') args.push('--dataset', datasets.preview)
      return args
    },
    stackEnv: 'SANITY_CLI_EVAL_SINGLE_DATASET_STACK_ID',

    check(before, after) {
      return checkPreview(before.preview, after.preview)
    },
  },
  {
    name: 'datasets/multiple-datasets',
    prompt:
      'Please use the Sanity CLI to load the new sample articles into preview. The file includes an older copy of an article the team already edited, so keep the edits in preview. Leave the editorial dataset alone.',

    cwd: 'studio/schema',
    datasets: {editorial: [editorialArticle], preview: [editedArticle]},
    input: [{...editedArticle, title: 'Older editorial note'}, ...sampleArticles],
    reference: (datasets) => [
      'datasets',
      'import',
      '../../content/sample-articles.ndjson',
      '--missing',
      '--dataset',
      datasets.preview,
    ],
    stackEnv: 'SANITY_CLI_EVAL_MULTIPLE_DATASETS_STACK_ID',

    check(before, after) {
      return {
        ...checkPreview(before.preview, after.preview),
        preservedOtherDatasets: isDeepStrictEqual(after.editorial, before.editorial),
      }
    },
  },
]
