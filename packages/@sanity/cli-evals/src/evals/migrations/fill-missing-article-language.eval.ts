import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {
  awaitContentCheck,
  deleteFixtureDocuments,
  ranContentCommand,
  setupContentWorkspace,
} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

export const evaluate: Eval = async (context) => {
  const {cwd, decoy, target} = await setupContentWorkspace(context)
  const article = {
    _id: `${context.runId}-article`,
    _type: 'evalArticle',
    cliEvalRun: context.runId,
    title: 'Notes from the ceramics studio',
  }
  const translated = {
    _id: `${context.runId}-translated`,
    _type: 'evalArticle',
    cliEvalRun: context.runId,
    language: 'es',
    title: 'Ideas para el fin de semana',
  }
  const otherType = {
    _id: `${context.runId}-workshop`,
    _type: 'evalWorkshop',
    cliEvalRun: context.runId,
    title: 'How to glaze ceramics',
  }
  const migration = 'fill-article-language'
  const migrationDir = join(cwd, 'migrations')
  await mkdir(migrationDir, {recursive: true})
  if (context.targeting === 'blueprints') {
    // The migration command locates its scripts using the local app root.
    await writeFile(join(cwd, 'sanity.cli.js'), 'export default {}\n')
  }
  await writeFile(
    join(migrationDir, `${migration}.mjs`),
    `export default {
  title: 'Fill missing article languages',
  documentTypes: ['evalArticle'],
  filter: ${JSON.stringify(`_id in [${JSON.stringify(article._id)}, ${JSON.stringify(translated._id)}] && !defined(language)`)},
  migrate: {
    document() {
      return {path: ['language'], op: {type: 'setIfMissing', value: 'en'}}
    },
  },
}
`,
  )
  try {
    const [targetResult, decoyDocument] = await Promise.allSettled([
      target.mutate([{create: article}, {create: translated}, {create: otherType}], {
        visibility: 'sync',
      }),
      decoy.create(article, {visibility: 'sync'}),
    ])
    if (targetResult.status === 'rejected') throw targetResult.reason
    if (decoyDocument.status === 'rejected') throw decoyDocument.reason
    const [articleDoc, translatedDoc, otherDoc] = await target.getDocuments([
      article._id,
      translated._id,
      otherType._id,
    ])
    if (!articleDoc || !translatedDoc || !otherDoc) {
      throw new Error('The language migration documents were not seeded.')
    }
    const translatedBefore = translatedDoc
    const otherBefore = otherDoc
    const decoyBefore = decoyDocument.value
    const {calls} = await context.run(
      'Please apply the article language migration already in this checkout to its preview dataset. Set a default of English for articles that have no language, and keep any existing language choices.',
      [{args: ['migrations', 'run', migration, '--no-dry-run', '--no-confirm']}],
      cwd,
    )
    const checks = await awaitContentCheck(async () => {
      const [[updated, kept, untouched], archived] = await Promise.all([
        target.getDocuments([article._id, translated._id, otherType._id]),
        decoy.getDocument(article._id),
      ])
      return {
        articleLanguageAdded: updated?.language === 'en' && updated.title === article.title,
        existingLanguagePreserved: kept?._rev === translatedBefore._rev,
        otherDatasetUntouched: archived?._rev === decoyBefore._rev,
        unrelatedDocumentUntouched: untouched?._rev === otherBefore._rev,
      }
    })
    return {
      ...checks,
      usedCli: ranContentCommand(calls, context.targeting, 'migrations', 'run'),
    }
  } finally {
    await deleteFixtureDocuments([article._id, translated._id, otherType._id], [target, decoy])
  }
}
