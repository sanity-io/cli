import {extract, type ReadEntry} from 'tar'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {downloadAndExtractRepo} from '../remoteTemplate.js'

vi.mock('tar', () => ({extract: vi.fn()}))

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
})
