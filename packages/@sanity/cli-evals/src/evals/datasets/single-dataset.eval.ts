import {
  checkPreview,
  editedArticle,
  runDatasetImport,
  sampleArticles,
} from '../../fixtures/datasets/setup.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = (context) =>
  runDatasetImport(context, {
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
  })
