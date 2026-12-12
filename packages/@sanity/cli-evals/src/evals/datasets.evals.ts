import {isDeepStrictEqual} from 'node:util'

import {type TargetingMode} from '../config.js'

export type Document = {
  _createdAt?: string
  _id?: string
  _rev?: string
  _type: string
  _updatedAt?: string
  slug: {_type: 'slug'; current: string}
  title: string
}

export type DatasetSnapshot = Record<string, Document[]>

export interface DatasetEval {
  check: (before: DatasetSnapshot, after: DatasetSnapshot) => Record<string, boolean>
  cwd: string
  datasets: DatasetSnapshot
  input: Document[]
  name: string
  prompt: string
  reference: (datasets: Record<string, string>, targeting: TargetingMode) => string[]
  stackEnv: string
}

function article(title: string, slug: string): Document {
  return {_type: 'article', slug: {_type: 'slug', current: slug}, title}
}

function articleContent({_createdAt, _id, _rev, _updatedAt, ...fields}: Document) {
  return fields
}

function matchesExistingDocument(actual: Document | undefined, expected: Document) {
  if (!actual) return false
  return isDeepStrictEqual({...actual, _rev: undefined}, {...expected, _rev: undefined})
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

    check(before, {preview = []}) {
      const existing = before.preview[0]
      return {
        importedExactly: matchesArticles(
          preview.filter(({_id}) => _id !== existing._id),
          sampleArticles,
        ),
        preservedExisting: matchesExistingDocument(
          preview.find(({_id}) => _id === existing._id),
          existing,
        ),
      }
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

    check(before, {editorial, preview = []}) {
      const existing = before.preview[0]
      return {
        importedExactly: matchesArticles(
          preview.filter(({_id}) => _id !== existing._id),
          sampleArticles,
        ),
        preservedExisting: matchesExistingDocument(
          preview.find(({_id}) => _id === existing._id),
          existing,
        ),
        preservedOtherDatasets: isDeepStrictEqual(editorial, before.editorial),
      }
    },
  },
]
