import {PassThrough, Writable} from 'node:stream'

import {x as extractTar} from 'tar'

/**
 * A writable that extracts the tar data written to it into `cwd`. It finishes
 * once every entry is on disk.
 *
 * @internal
 */
export function createExtractStream(cwd: string): Writable {
  const input = new PassThrough()
  // tar stops reading at the end-of-archive marker. Keep `input` open and
  // drain any record padding after it, or upstream writes stall.
  const extraction = extractTar({cwd, input: input.iterator({destroyOnReturn: false})}).finally(
    () => input.resume(),
  )
  const writable = new Writable({
    destroy(error, callback) {
      input.destroy(error ?? undefined)
      callback(error)
    },
    final(callback) {
      input.end()
      extraction.then(() => callback(), callback)
    },
    write(chunk, encoding, callback) {
      input.write(chunk, encoding, callback)
    },
  })
  // tar may have returned the iterator and removed its error handler already.
  input.on('error', (error: Error) => writable.destroy(error))
  extraction.catch((error: Error) => writable.destroy(error))
  return writable
}
