import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {c} from 'tar'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {
  downloadAndExtractRepo,
  getGitHubRawContentUrl,
  getGitHubRepoInfo,
} from '../remoteTemplate.js'

vi.mock('@sanity/cli-core', () => ({
  subdebug: () => vi.fn(),
}))

describe('downloadAndExtractRepo', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it.each([
    ['Studio Starter', 'Studio%20Starter'],
    ['Studio%20Starter', 'Studio%2520Starter'],
  ])('extracts the selected folder named %s', async (folder, encodedFolder) => {
    const tempDir = await mkdtemp(join(tmpdir(), 'remote-template-'))
    try {
      const selected = join(tempDir, 'templates-main', 'examples', folder)
      const sibling = join(tempDir, 'templates-main', 'examples', `${folder}-other`)
      const output = join(tempDir, 'output')
      await mkdir(selected, {recursive: true})
      await mkdir(sibling, {recursive: true})
      await mkdir(output)
      await writeFile(join(selected, 'package.json'), '{"name":"studio"}')
      await writeFile(join(sibling, 'other.txt'), 'Other template')

      const tarball = join(tempDir, 'template.tar.gz')
      await c({cwd: tempDir, file: tarball, gzip: true}, ['templates-main'])
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce(Response.json({default_branch: 'main'}))
          .mockResolvedValueOnce(new Response(new Uint8Array(await readFile(tarball)))),
      )

      const repoInfo = await getGitHubRepoInfo(
        `https://github.com/owner/templates/tree/main/examples/${encodedFolder}`,
      )
      expect(getGitHubRawContentUrl(repoInfo)).toBe(
        `https://raw.githubusercontent.com/owner/templates/main/examples/${encodedFolder}`,
      )
      await downloadAndExtractRepo(output, repoInfo)

      expect(await readdir(output)).toEqual(['package.json'])
      expect(await readFile(join(output, 'package.json'), 'utf8')).toBe('{"name":"studio"}')
    } finally {
      await rm(tempDir, {force: true, recursive: true})
    }
  })
})
