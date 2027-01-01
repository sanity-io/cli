import {extract, type ReadEntry} from 'tar'
import {afterEach, expect, test, vi} from 'vitest'

import {downloadAndExtractRepo} from '../remoteTemplate.js'

vi.mock('tar', () => ({extract: vi.fn()}))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('skips version-control metadata at any depth in a remote template', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('archive')))

  await downloadAndExtractRepo('/project', {
    branch: 'main',
    filePath: '',
    name: 'example',
    username: 'sanity-io',
  })

  const [{filter}] = vi.mocked(extract).mock.calls[0]
  const entry = {type: 'File'} as ReadEntry
  expect(filter?.('example-main/.git', entry)).toBe(false)
  expect(filter?.('example-main/apps/studio/.HG ./example', entry)).toBe(false)
  expect(filter?.('example-main/apps/studio/.svn/example', entry)).toBe(false)
  expect(filter?.('example-main/apps/studio/.gitignore', entry)).toBe(true)
  expect(filter?.('example-main/apps/studio/README.md', entry)).toBe(true)
})
