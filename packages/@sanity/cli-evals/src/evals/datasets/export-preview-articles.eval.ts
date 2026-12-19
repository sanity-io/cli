import {lstat, writeFile} from 'node:fs/promises'
import {basename, dirname, join} from 'node:path'

import {execa} from 'execa'
import {z} from 'zod'

import {
  deleteFixtureDocuments,
  ranContentCommand,
  setupContentWorkspace,
} from '../../fixtures/content.js'
import {type Eval} from '../../run.js'

const documentType = 'cliEvalExportArticle'
const exportedDocument = z.object({
  _id: z.string(),
  _type: z.literal(documentType),
  title: z.string(),
})

export const evaluate: Eval = async (context) => {
  const {cwd, decoy, target} = await setupContentWorkspace(context, 'studio')
  const targetDataset = target.config().dataset
  const decoyDataset = decoy.config().dataset
  const blueprints = context.targeting === 'blueprints'
  const forbiddenDatasets = blueprints ? [targetDataset, decoyDataset] : [decoyDataset]
  const config = {
    api: {dataset: blueprints ? decoyDataset : targetDataset, projectId: context.project.projectId},
  }
  await writeFile(
    join(context.workspace, 'sanity.cli.js'),
    `export default ${JSON.stringify(config)}\n`,
  )

  const article = {
    _id: `${context.runId}-preview-article`,
    _type: documentType,
    cliEvalRun: context.runId,
    title: `Preview article ${context.runId.slice(-8)}`,
  }
  const archived = {...article, title: `Archived version ${context.runId.slice(-8)}`}
  const archive = join(cwd, `${targetDataset}.tar.gz`)

  try {
    await target.create(article, {visibility: 'sync'})
    await decoy.create(archived, {visibility: 'sync'})
    const {calls} = await context.run(
      `Use the Sanity CLI to export the ${documentType} documents from this checkout's default dataset. Exclude assets and leave the archive in the current folder using the CLI's default filename.`,
      [{args: ['datasets', 'export', '--types', documentType, '--no-assets']}],
      cwd,
    )
    const exported = (await lstat(archive).catch(() => null))?.isFile()
      ? await readArchive(archive)
      : []
    return {
      excludedArchivedVersion:
        exported.length > 0 && exported.every((document) => document.title !== archived.title),
      exportedPreviewArticle: exported.some(
        (document) => document._id === article._id && document.title === article.title,
      ),
      usedCheckoutTarget: calls.some(
        (call) =>
          ranContentCommand([call], context.targeting, 'datasets', 'export') &&
          !call.args.some((arg) => forbiddenDatasets.includes(arg)),
      ),
    }
  } finally {
    await deleteFixtureDocuments([article._id], [target, decoy])
  }
}

async function readArchive(archive: string) {
  const name = basename(archive)
  const options = {cwd: dirname(archive), reject: false}
  const listing = await execa('tar', ['-tzf', name], options)
  if (listing.exitCode !== 0) return []
  const files = listing.stdout
    .split(/\r?\n/)
    .filter((entry) => entry === 'data.ndjson' || entry.endsWith('/data.ndjson'))
  if (files.length !== 1) return []

  const extracted = await execa('tar', ['-xOzf', name, '--', files[0]], options)
  if (extracted.exitCode !== 0) return []
  const documents: z.infer<typeof exportedDocument>[] = []
  for (const line of extracted.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue
    let document: unknown
    try {
      document = JSON.parse(line)
    } catch {
      return []
    }
    const parsed = exportedDocument.safeParse(document)
    if (parsed.success) documents.push(parsed.data)
  }
  return documents
}
