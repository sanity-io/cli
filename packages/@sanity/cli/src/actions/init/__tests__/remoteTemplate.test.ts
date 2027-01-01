import {mkdir, mkdtemp, readdir, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

import {create, extract, type ReadEntry} from 'tar'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {
  downloadAndExtractRepo,
  getGitHubRawContentUrl,
  getGitHubRepoInfo,
} from '../remoteTemplate.js'

vi.mock('tar', async (importOriginal) => ({
  ...(await importOriginal<typeof import('tar')>()),
  extract: vi.fn(),
}))

const repo = {branch: 'main', filePath: 'template', name: 'example', username: 'sanity-io'}

describe('downloadAndExtractRepo', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  test('extracts regular files and directories from the selected template', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('archive')))

    await downloadAndExtractRepo('/project', repo)

    const [options] = vi.mocked(extract).mock.calls[0]
    expect(options.cwd).toBe('/project')
    expect(options.strip).toBe(2)
    expect(options.filter?.('example-main/', {type: 'Directory'} as ReadEntry)).toBe(false)
    expect(options.filter?.('example-main/template/src/', {type: 'Directory'} as ReadEntry)).toBe(
      true,
    )
    expect(
      options.filter?.('example-main/template/src/example.ts', {type: 'File'} as ReadEntry),
    ).toBe(true)
    expect(options.filter?.('example-main/other/example.ts', {type: 'File'} as ReadEntry)).toBe(
      false,
    )
  })

  test.each(['SymbolicLink', 'Link'] as const)('skips %s entries in the template', async (type) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('archive')))

    await downloadAndExtractRepo('/project', repo)

    const [options] = vi.mocked(extract).mock.calls[0]
    expect(options.filter?.('example-main/template/src/example.ts', {type} as ReadEntry)).toBe(
      false,
    )
  })

  test.each([
    ['Studio Starter', 'Studio%20Starter'],
    ['Studio%20Starter', 'Studio%2520Starter'],
  ])('extracts the selected folder named %s', async (folder, encodedFolder) => {
    const tar = await vi.importActual<typeof import('tar')>('tar')
    vi.mocked(extract).mockImplementationOnce(tar.extract)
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
      await create({cwd: tempDir, file: tarball, gzip: true}, ['templates-main'])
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
