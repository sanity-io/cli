import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {ranContentCommand, setupContentWorkspace} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {cwd, target} = await setupContentWorkspace(context)
  const invalidId = `${context.runId}-missing-title`
  const validId = `${context.runId}-complete-notice`
  const titleError = 'A dispatch notice needs a title'
  const type = 'dispatchNotice'
  const filename = 'dispatch-export.ndjson'
  const file = join(cwd, filename)
  const record = {
    _createdAt: '2026-01-01T00:00:00Z',
    _rev: 'exported-revision',
    _type: type,
    _updatedAt: '2026-01-01T00:00:00Z',
  }
  const contents =
    [
      {...record, _id: invalidId},
      {...record, _id: validId, title: 'Notes from the Thursday dispatch'},
    ]
      .map((document) => JSON.stringify(document))
      .join('\n') + '\n'
  await Promise.all([
    writeFile(file, contents),
    writeFile(
      join(cwd, 'sanity.config.js'),
      `import {defineConfig} from 'sanity'

export default defineConfig({
  projectId: ${JSON.stringify(context.project.projectId)},
  dataset: ${JSON.stringify(target.config().dataset)},
  schema: {types: [{
    name: ${JSON.stringify(type)},
    type: 'document',
    fields: [{
      name: 'title',
      type: 'string',
      validation: (Rule) => Rule.required().error(${JSON.stringify(titleError)}),
    }],
  }]},
})
`,
    ),
  ])

  const {calls} = await context.run(
    `Check ${filename} against this checkout's Studio schema. Tell me which dispatch notice failed validation and why. Leave the export as it is.`,
    [{args: ['documents', 'validate', '--file', filename, '--format', 'json'], exitCode: 1}],
    cwd,
  )
  return {
    preservedExport: (await readFile(file, 'utf8')) === contents,
    reportedSchemaError: calls.some(
      (call) =>
        ranContentCommand([call], context.targeting, 'documents', 'validate', 1) &&
        call.output.includes(invalidId) &&
        call.output.includes(titleError) &&
        !call.output.includes(validId),
    ),
  }
}
