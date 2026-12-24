import {createWriteStream} from 'node:fs'
import {Transform} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {createGzip} from 'node:zlib'

import {nodeReadableFromWeb} from '@sanity/cli-core/request'
import {c as createTar} from 'tar'

import {backupDownloadDebug} from './backupDownloadDebug.js'

// ProgressCb is a callback that is called with the number of bytes processed so far.
type ProgressCb = (processedBytes: number) => void

/**
 * Creates a compressed tarball of the given directory and writes it to the specified file path
 *
 * @param tmpOutDir - The directory to archive
 * @param outFilePath - The output file path for the compressed tarball
 * @param progressCb - Callback function called with the number of bytes processed
 */
export async function archiveDir(
  tmpOutDir: string,
  outFilePath: string,
  progressCb: ProgressCb,
): Promise<void> {
  let processedBytes = 0
  const progress = new Transform({
    transform(chunk: Uint8Array, _encoding, callback) {
      processedBytes += chunk.length
      progressCb(processedBytes)
      callback(null, chunk)
    },
  })

  try {
    await pipeline(
      nodeReadableFromWeb(createTar({cwd: tmpOutDir}, ['.'])),
      progress,
      createGzip(),
      createWriteStream(outFilePath),
    )
  } catch (err) {
    backupDownloadDebug('Archive error: %s', err instanceof Error ? err.message : String(err))
    throw err
  }
  backupDownloadDebug('Archive completed successfully')
}
