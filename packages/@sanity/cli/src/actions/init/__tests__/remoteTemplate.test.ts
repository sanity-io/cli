import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {create} from 'tar'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {downloadAndExtractRepo} from '../remoteTemplate.js'

let workDir: string

async function createRepoArchive(): Promise<ArrayBuffer> {
  const repoDir = join(workDir, 'repo-main')
  await mkdir(join(repoDir, 'templates', 'blog'), {recursive: true})
  await writeFile(join(repoDir, 'README.md'), 'root readme')
  await writeFile(join(repoDir, 'templates', 'blog', 'package.json'), '{"name":"blog"}')
  const stream = create({cwd: workDir, gzip: true}, ['repo-main'])
  return new Response(stream).arrayBuffer()
}

beforeEach(async () => {
  workDir = await mkdtemp(join(tmpdir(), 'remote-template-'))
})

afterEach(async () => {
  vi.restoreAllMocks()
  await rm(workDir, {force: true, recursive: true})
})

describe('downloadAndExtractRepo', () => {
  test('extracts the requested folder of the downloaded repository into the root', async () => {
    const archive = await createRepoArchive()
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(archive))
    const root = join(workDir, 'out')
    await mkdir(root)

    await downloadAndExtractRepo(
      root,
      {branch: 'main', filePath: 'templates/blog', name: 'repo', username: 'acme'},
      'token',
    )

    expect(fetchSpy).toHaveBeenCalledWith('https://codeload.github.com/acme/repo/tar.gz/main', {
      headers: {Authorization: 'Bearer token'},
    })
    expect(await readdir(root)).toEqual(['package.json'])
    expect(await readFile(join(root, 'package.json'), 'utf8')).toBe('{"name":"blog"}')
  })
})
