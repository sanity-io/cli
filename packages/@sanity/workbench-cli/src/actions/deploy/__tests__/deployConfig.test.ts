import {Readable} from 'node:stream'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  MEDIA_LIBRARY_CONFIG_CONTRACT_VERSION,
  type WorkbenchConfigValue,
} from '../../../contract.js'
import {deployConfig, resolveInstallationId, summarizeConfig} from '../deployConfig.js'
import {anInstallation} from './fixtures/installations.js'

const mockGetGlobalCliClient = vi.hoisted(() => vi.fn())
const mockRequest = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getGlobalCliClient: mockGetGlobalCliClient,
}))

// The tarball content is irrelevant here — stub a readable so no build output
// has to exist on disk.
vi.mock('tar', () => ({c: () => Readable.from(['remote'])}))

/** Answer the installations list with `data`, and the config POST with a record. */
function stubBrett(data: unknown[]) {
  mockRequest.mockImplementation(async ({method, url}) => {
    if (url === '/installations' && (!method || method === 'GET')) return {data}
    if (method === 'POST') return {id: 'cfg_1', installationId: 'inst_1', isActive: true}
    throw new Error(`unexpected request to ${url}`)
  })
}

describe('resolveInstallationId', () => {
  beforeEach(() => mockGetGlobalCliClient.mockResolvedValue({request: mockRequest}))
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test('resolves the org media-library installation in one unpaginated request', async () => {
    stubBrett([
      anInstallation({id: 'inst_studio', name: 'some-studio'}),
      anInstallation({id: 'inst_ml', name: 'media-library'}),
    ])

    const id = await resolveInstallationId({appType: 'media-library', organizationId: 'org-1'})

    expect(id).toBe('inst_ml')
    expect(mockRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        query: {limit: 'none', organizationId: 'org-1'},
        url: '/installations',
      }),
    )
  })

  test('returns undefined when the org has no media-library installation', async () => {
    stubBrett([anInstallation({id: 'inst_a', name: 'dashboard'})])
    expect(
      await resolveInstallationId({appType: 'media-library', organizationId: 'org-1'}),
    ).toBeUndefined()
  })

  test('throws for an app type with no resolver', async () => {
    await expect(
      resolveInstallationId({appType: 'canvas', organizationId: 'org-1'}),
    ).rejects.toThrow(/unknown app type: canvas/)
    expect(mockRequest).not.toHaveBeenCalled()
  })
})

describe('deployConfig', () => {
  beforeEach(() => mockGetGlobalCliClient.mockResolvedValue({request: mockRequest}))
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test('POSTs the tarball to the installation as a session-token multipart upload', async () => {
    stubBrett([])

    await deployConfig({
      appType: 'media-library',
      installationId: 'inst_ml',
      sourceDir: '/tmp/build/app',
    })

    expect(mockGetGlobalCliClient).toHaveBeenCalledWith(
      expect.objectContaining({requireUser: true}),
    )
    const post = mockRequest.mock.calls.find(([arg]) => arg.method === 'POST')?.[0]
    expect(post.url).toBe('/installations/inst_ml/configs')
    expect(post.headers['content-type']).toMatch(/multipart\/form-data/)
  })

  test('sends the config contract version, not a package version', async () => {
    stubBrett([])

    await deployConfig({
      appType: 'media-library',
      installationId: 'inst_ml',
      sourceDir: '/tmp/build/app',
    })

    const post = mockRequest.mock.calls.find(([arg]) => arg.method === 'POST')?.[0]
    const chunks: Buffer[] = []
    for await (const chunk of post.body) chunks.push(Buffer.from(chunk))

    expect(Buffer.concat(chunks).toString()).toMatch(
      new RegExp(`name="version"\\r\\n\\r\\n${MEDIA_LIBRARY_CONFIG_CONTRACT_VERSION}\\r\\n`),
    )
  })
})

describe('summarizeConfig', () => {
  test('names the dashboard configuration source', () => {
    expect(summarizeConfig({appType: 'dashboard', src: './src/dashboard.ts'})).toBe(
      'Dashboard configuration: ./src/dashboard.ts',
    )
  })

  test('lists a media library config as a heading with one entry-point line per field', () => {
    expect(
      summarizeConfig({
        appType: 'media-library',
        fields: [
          {name: 'title', src: './src/title.ts', title: 'Title'},
          {name: 'author', src: './src/author.ts', title: 'Author'},
        ],
      }),
    ).toBe(
      'Media library fields:\n  Title (title): ./src/title.ts\n  Author (author): ./src/author.ts',
    )
  })

  test('throws for an unhandled app type', () => {
    expect(() =>
      summarizeConfig({appType: 'canvas', fields: []} as unknown as WorkbenchConfigValue),
    ).toThrow(/unknown app type: canvas/)
  })
})
