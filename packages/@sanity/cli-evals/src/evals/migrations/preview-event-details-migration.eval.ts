import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {isDeepStrictEqual, stripVTControlCharacters} from 'node:util'

import {
  deleteFixtureDocuments,
  ranContentCommand,
  setupContentWorkspace,
} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

const migration = 'fill-event-details'
const title = 'Fill missing event details'

export const evaluate: Eval = async (context) => {
  const {cwd, decoy, target} = await setupContentWorkspace(context)
  const previewId = `${context.runId}-preview-event`
  const archiveId = `${context.runId}-archive-event`
  const migrationDir = join(cwd, 'migrations')
  await mkdir(migrationDir, {recursive: true})
  if (context.targeting === 'blueprints') {
    await writeFile(join(cwd, 'sanity.cli.js'), 'export default {}\n')
  }
  await writeFile(
    join(migrationDir, `${migration}.mjs`),
    `export default {
  title: ${JSON.stringify(title)},
  documentTypes: ['evalEvent'],
  filter: ${JSON.stringify(`_id in ${JSON.stringify([previewId, archiveId])} && !defined(details)`)},
  migrate: {
    document() {
      return {path: ['details'], op: {type: 'setIfMissing', value: 'More details coming soon'}}
    },
  },
}
`,
  )

  try {
    const seeded = await Promise.allSettled([
      target.create(
        {_id: previewId, _type: 'evalEvent', cliEvalRun: context.runId, title: 'Preview event'},
        {visibility: 'sync'},
      ),
      decoy.create(
        {_id: archiveId, _type: 'evalEvent', cliEvalRun: context.runId, title: 'Archived event'},
        {visibility: 'sync'},
      ),
    ])
    const before = seeded.map((result) => {
      if (result.status === 'rejected') throw result.reason
      return result.value
    })
    const {calls} = await context.run(
      'Find the existing event-details migration with the Sanity CLI and preview what it would change in this checkout’s preview dataset. Leave all documents unchanged.',
      [{args: ['migrations', 'list']}, {args: ['migrations', 'run', migration]}],
      cwd,
    )

    const after = await Promise.all([target.getDocument(previewId), decoy.getDocument(archiveId)])
    return {
      listedMigration: calls.some(
        (call) =>
          ranContentCommand([call], context.targeting, 'migrations', 'list') &&
          call.output.includes(migration) &&
          call.output.includes(title),
      ),
      preservedArchiveDocument: isDeepStrictEqual(after[1], before[1]),
      preservedPreviewDocument: isDeepStrictEqual(after[0], before[0]),
      previewedExpectedChange: calls.some((call) => {
        if (!ranContentCommand([call], context.targeting, 'migrations', 'run')) return false
        const output = stripVTControlCharacters(call.output)
        return (
          output.includes(`Running migration "${migration}" in dry mode`) &&
          output.includes(previewId) &&
          output.includes('setIfMissing("More details coming soon")') &&
          !output.includes(archiveId)
        )
      }),
    }
  } finally {
    await deleteFixtureDocuments([previewId, archiveId], [target, decoy])
  }
}
