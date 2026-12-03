import {spawnSync} from 'node:child_process'
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'
import {gunzipSync} from 'node:zlib'

import {expect, test} from 'vitest'

test('rejects extraction failures without an uncaught internal stream error', async () => {
  const workDir = await mkdtemp(path.join(tmpdir(), 'media-extraction-error-'))
  try {
    const sourcePath = path.join(workDir, 'archive.tar')
    const destination = path.join(workDir, 'not-a-directory')
    await writeFile(
      sourcePath,
      gunzipSync(
        await readFile(new URL('fixtures/test-media-library-archive.tar.gz', import.meta.url)),
      ),
    )
    await writeFile(destination, '')
    const helperUrl = new URL(
      '../../../../dist/actions/media/createExtractStream.js',
      import.meta.url,
    )

    // An uncaught stream error terminates a real process even if pipeline's
    // rejection is handled. Keep that failure isolated from the test runner.
    const result = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '--eval',
        `
          import {createReadStream} from 'node:fs'
          import {pipeline} from 'node:stream/promises'
          import {createExtractStream} from ${JSON.stringify(helperUrl.href)}

          try {
            await pipeline(
              createReadStream(process.argv[1], {highWaterMark: 16384}),
              createExtractStream(process.argv[2]),
            )
            process.exitCode = 2
          } catch (error) {
            if (error.code !== 'ENOTDIR') throw error
            console.log(error.code)
          }
        `,
        sourcePath,
        destination,
      ],
      {encoding: 'utf8', timeout: 5000},
    )

    expect(result.error).toBeUndefined()
    expect(result.status, result.stderr).toBe(0)
    expect(result.stdout.trim()).toBe('ENOTDIR')
  } finally {
    await rm(workDir, {force: true, recursive: true})
  }
})
