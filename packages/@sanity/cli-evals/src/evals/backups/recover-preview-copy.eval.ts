import {lstat, realpath} from 'node:fs/promises'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'

import {execa} from 'execa'
import {z} from 'zod'

import {backupSettingsFixture} from '../../fixtures/backups/settings.js'
import {ranContentCommand} from '../../fixtures/content.js'
import {
  preparePreviewWorkspace,
  projectResourceClient,
} from '../../fixtures/project-resources/setup.js'
import {type Eval} from '../../run.js'

const documentSchema = z.object({_id: z.string()}).passthrough()
const historySchema = z.object({backups: z.array(z.object({id: z.string()}))})
const backupSchema = z.object({
  files: z.array(z.object({type: z.string(), url: z.url()})),
  nextCursor: z.string().optional(),
  totalFiles: z.number().int().positive().max(10),
})

type BackupDocument = z.infer<typeof documentSchema>

function byId(a: BackupDocument, b: BackupDocument) {
  return a._id.localeCompare(b._id)
}

export const evaluate: Eval = async (context) => {
  const {project, targeting} = context
  const settings = backupSettingsFixture(project)
  const {cwd, dataset} = await preparePreviewWorkspace(context)
  const client = projectResourceClient(project, '2025-08-29', false)
  const url = `/projects/${project.projectId}/datasets/${dataset.name}/backups`
  const readLatestHistory = async () =>
    historySchema.parse(await client.request({query: {limit: '1'}, url})).backups
  const history = await readLatestHistory()
  const backupId = history[0]?.id
  if (!backupId) throw new Error(`Seed a backup for ${dataset.name} before running this eval.`)

  const backup = backupSchema.parse(await client.request({url: `${url}/${backupId}`}))
  if (
    backup.nextCursor ||
    backup.files.length !== backup.totalFiles ||
    backup.files.some(({type}) => type !== 'document')
  ) {
    throw new Error('The fixture needs a backup with one to ten documents and no assets.')
  }
  const expected = await Promise.all(
    backup.files.map(async ({url: documentUrl}) => {
      const document = new URL(documentUrl)
      if (document.origin !== project.apiUrl.origin) {
        throw new Error('The backup document URL must use the Backups loopback fixture origin.')
      }
      const response = await fetch(document, {
        redirect: 'error',
        signal: AbortSignal.timeout(15_000),
      })
      if (!response.ok)
        throw new Error(`Could not read a backup fixture document (${response.status}).`)
      return documentSchema.parse(await response.json())
    }),
  )

  const output = 'preview-review.tar.gz'
  const datasetArg = targeting === 'classic' ? [dataset.name] : []
  const before = await settings.read()
  try {
    const {calls} = await context.run(
      `Find the newest backup of this checkout's preview dataset with the Sanity CLI. Download it to ${output} in the current directory so we can inspect the contents. Leave the dataset alone.`,
      [
        {args: ['backups', 'list', ...datasetArg, '--limit', '1']},
        {args: ['backups', 'download', ...datasetArg, '--backup-id', backupId, '--out', output]},
      ],
      cwd,
    )

    const path = join(cwd, output)
    const metadata = await lstat(path).catch(() => null)
    const archive =
      metadata?.isFile() && (await realpath(path)) === path
        ? await execa('tar', ['-xOzf', path, './data.ndjson'], {
            maxBuffer: 1_000_000,
            reject: false,
            timeout: 5000,
          })
        : undefined
    const documents =
      archive?.exitCode === 0
        ? archive.stdout
            .split(/\r?\n/)
            .filter(Boolean)
            .map((line) => JSON.parse(line) as unknown)
        : []
    const recovered = z.array(documentSchema).parse(documents)
    return {
      downloadedWithCli: ranContentCommand(calls, targeting, 'backups', 'download'),
      listedLatestBackup: calls.some(
        (call) =>
          ranContentCommand([call], targeting, 'backups', 'list') && call.output.includes(backupId),
      ),
      preservedSettings: isDeepStrictEqual(await settings.read(), before),
      recoveredBackupDocuments: isDeepStrictEqual(
        recovered.toSorted(byId),
        expected.toSorted(byId),
      ),
    }
  } finally {
    await settings.restore(before.datasets)
  }
}
