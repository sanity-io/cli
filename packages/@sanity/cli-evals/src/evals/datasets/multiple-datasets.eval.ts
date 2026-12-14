import {isDeepStrictEqual} from 'node:util'

import {
  checkPreview,
  editedArticle,
  runDatasetImport,
  sampleArticles,
} from '../../fixtures/datasets/setup.js'
import {type Eval} from '../../run.js'

const editorialArticle = {
  _id: 'calendar',
  _type: 'article',
  slug: {_type: 'slug', current: 'calendar'},
  title: 'Editorial calendar',
} as const

export const evaluate: Eval = (context) =>
  runDatasetImport(context, {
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
  })
