import {basename, dirname} from 'node:path'
import {createGzip, type Gzip} from 'node:zlib'

import {nodeReadableFromWeb} from '@sanity/cli-core/request'
import {c as createTar} from 'tar'

/**
 * Packs `sourceDir` into a gzipped tarball whose single top-level entry is the directory itself.
 *
 * @internal
 */
export function createGzippedTarball(sourceDir: string): Gzip {
  return nodeReadableFromWeb(createTar({cwd: dirname(sourceDir)}, [basename(sourceDir)])).pipe(
    createGzip(),
  )
}
