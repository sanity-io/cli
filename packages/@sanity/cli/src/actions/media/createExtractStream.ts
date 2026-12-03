import {PassThrough, Writable} from 'node:stream'

import {extract} from 'tar'

/**
 * Extracts the tarball written to it into `cwd`, finishing only once every entry is on disk.
 *
 * @internal
 */
export function createExtractStream(cwd: string): Writable {
  const input = new PassThrough()
  const extraction = extract({cwd, input})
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
  extraction.catch((error: Error) => writable.destroy(error))
  return writable
}
