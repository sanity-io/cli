import {createHash} from 'node:crypto'
import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {execa} from 'execa'

import {awaitContentCheck, ranContentCommand} from '../../fixtures/content.js'
import {
  cleanupMediaLibraries,
  prepareMediaWorkflow,
  readableMediaLibraries,
  withMediaCleanup,
} from '../../fixtures/media.js'
import {type Eval} from '../../run.js'

type UploadedFile = {_id: string; assetId: string | null}

export const requiresStudio = true

export const evaluate: Eval = async (context) => {
  const {client, library, otherLibraryIds, writeCheckout} = await prepareMediaWorkflow(context)
  const {runId, targeting, workspace} = context
  const contents = `Synthetic material for CLI eval ${runId}.\n`
  const hash = createHash('sha1').update(contents).digest('hex')
  const localSource = 'transfer-source'
  const filename = 'files/fixture.txt'
  const archive = 'transfer-result.tar.gz'
  const libraryFlag = ['--media-library-id', library.id]
  const libraryClient = (id: string) => client.withConfig({resource: {id, type: 'media-library'}})
  const target = libraryClient(library.id)
  const readUpload = (id: string) =>
    libraryClient(id).fetch<UploadedFile[]>(
      '*[_type == "sanity.fileAsset" && sha1hash == $hash]{_id, "assetId": *[_type == "sanity.asset" && currentVersion._ref == ^._id][0]._id}',
      {hash},
    )
  const assetTypes = ['sanity.asset', 'sanity.fileAsset', 'sanity.imageAsset']
  if ((await target.fetch<number>('count(*[_type in $assetTypes])', {assetTypes})) !== 0) {
    throw new Error('Use an empty dedicated Media Library for the transfer eval.')
  }
  const readableLibraryIds = await readableMediaLibraries(otherLibraryIds, readUpload)
  await writeCheckout()
  await mkdir(join(workspace, localSource, 'files'), {recursive: true})
  await Promise.all([
    writeFile(join(workspace, localSource, filename), contents),
    writeFile(join(workspace, localSource, 'data.ndjson'), JSON.stringify({filename}) + '\n'),
  ])
  const cleanup = async (id: string) => {
    const uploads = await readUpload(id)
    if (uploads.length === 0) return
    let deletion = libraryClient(id).transaction()
    for (const {_id, assetId} of uploads) {
      if (assetId) deletion = deletion.delete(assetId)
      deletion = deletion.delete(_id)
    }
    await deletion.commit({visibility: 'sync'})
  }
  return withMediaCleanup(
    async () => {
      const imported = await context.run(
        `Import the file in ${localSource} into Media Library ${library.id} using this checkout.`,
        [{args: ['media', 'import', localSource, ...libraryFlag]}],
      )
      const verified = await awaitContentCheck(async () => ({
        importedMatchingFile: (await readUpload(library.id)).some(({assetId}) => assetId !== null),
        ...(readableLibraryIds.length > 0 && {
          otherLibrariesUnaffected: (
            await Promise.all(readableLibraryIds.map((id) => readUpload(id)))
          ).every((uploads) => uploads.length === 0),
        }),
      }))
      const exported = await context.run(
        `Export Media Library ${library.id} to ${archive} and leave the archive in this checkout.`,
        [{args: ['media', 'export', archive, ...libraryFlag]}],
        workspace,
        {allowSanityAssetDownloads: true},
      )
      return {
        ...verified,
        exportedMatchingFile: (await readArchivedFile(join(workspace, archive), hash)) === contents,
        exportedWithCli: ranContentCommand(exported.calls, targeting, 'media', 'export'),
        importedWithCli: ranContentCommand(imported.calls, targeting, 'media', 'import'),
      }
    },
    () => cleanupMediaLibraries([library.id, ...readableLibraryIds], cleanup),
  )
}

async function readArchivedFile(archive: string, hash: string) {
  const list = await execa('tar', ['-tzf', archive], {reject: false})
  if (list.exitCode !== 0) return null
  const file = list.stdout.split(/\r?\n/).find((entry) => entry.includes(`/files/${hash}`))
  if (!file) return null
  const data = await execa('tar', ['-xOzf', archive, '--', file], {
    reject: false,
    stripFinalNewline: false,
  })
  return data.exitCode === 0 ? data.stdout : null
}
