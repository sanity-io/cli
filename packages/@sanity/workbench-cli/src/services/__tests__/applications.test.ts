import {Readable} from 'node:stream'
import {type Gzip} from 'node:zlib'

import {getGlobalCliClient} from '@sanity/cli-core'
import FormData from 'form-data'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  type BrettAccess,
  type BrettInterface,
  type BrettWorkspace,
  createApplication,
  createDeployment,
  getApplication,
  getApplicationUrl,
  getWorkbenchUrl,
  listApplications,
  removeApplicationIcon,
  setApplicationIcon,
  updateApplication,
} from '../applications.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalCliClient: vi.fn(),
}))

const mockClient = {request: vi.fn()}
// A gzip stream is opaque to the service; a readable stands in for the tarball.
const tarball = () => Readable.from(['remote']) as unknown as Gzip
const interfaces: BrettInterface[] = [
  {metadata: null, moduleId: 'App', name: 'app', title: 'App', type: 'app', version: '1.0.0'},
]
const workspaces: BrettWorkspace[] = [
  {
    basePath: '/',
    dataset: 'production',
    name: 'default',
    projectId: 'proj-1',
    schemaDescriptorId: 'desc-1',
    title: 'Default',
  },
]
const access: BrettAccess[] = [{resourceId: 'proj-1.production', resourceType: 'dataset'}]
const mfManifest = {id: 'my-studio', metaData: {remoteEntry: {name: 'remoteEntry-abc.js'}}}

/** The (name, value) pairs a call appended to its FormData. */
function appendedFields(): Array<[string, unknown]> {
  return appendSpy.mock.calls.map((call: unknown[]) => [call[0], call[1]] as [string, unknown])
}
let appendSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.mocked(getGlobalCliClient).mockResolvedValue(mockClient as never)
  appendSpy = vi.spyOn(FormData.prototype, 'append')
})

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})

describe('getApplication', () => {
  test('resolves the application at vX with a user session', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_1', title: 'App', type: 'coreApp'})

    expect(await getApplication('app_1')).toMatchObject({id: 'app_1'})
    expect(getGlobalCliClient).toHaveBeenCalledWith({apiVersion: 'vX', requireUser: true})
    expect(mockClient.request).toHaveBeenCalledWith({url: '/applications/app_1'})
  })

  test('requests config.mfManifest when included', async () => {
    mockClient.request.mockResolvedValueOnce({config: {mfManifest: {id: 'app'}}, id: 'app_1'})

    expect(await getApplication('app_1', 'config.mfManifest')).toMatchObject({
      config: {mfManifest: {id: 'app'}},
    })
    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.mfManifest'},
      url: '/applications/app_1',
    })
  })

  test('returns null when the application does not exist (404)', async () => {
    mockClient.request.mockRejectedValueOnce({statusCode: 404})
    expect(await getApplication('missing')).toBeNull()
  })

  test('rethrows any non-404 error', async () => {
    mockClient.request.mockRejectedValueOnce({statusCode: 500})
    await expect(getApplication('app_1')).rejects.toMatchObject({statusCode: 500})
  })
})

describe('listApplications', () => {
  test('GETs the organization’s applications in one page (limit=none)', async () => {
    const apps = [
      {id: 'app_1', organizationId: 'org-1', slug: 'agent', title: 'Agent', type: 'coreApp'},
      {id: 'app_2', organizationId: 'org-1', slug: 'media-library', title: 'ML', type: 'coreApp'},
    ]
    mockClient.request.mockResolvedValueOnce({data: apps})

    expect(await listApplications('org-1')).toEqual(apps)
    expect(getGlobalCliClient).toHaveBeenCalledWith({apiVersion: 'vX', requireUser: true})
    expect(mockClient.request).toHaveBeenCalledWith({
      query: {limit: 'none', organizationId: 'org-1'},
      url: '/applications',
    })
  })
})

describe('createApplication', () => {
  test('POSTs a coreApp create as JSON, without deployment parts or studio config', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_1'})

    await createApplication({
      organizationId: 'org-1',
      slug: 'abc123',
      title: 'Drop Desk',
      type: 'coreApp',
    })

    // A record-only create is a plain JSON POST — no multipart, no deployment
    // parts (version/interfaces/tarball/workspaces), no config, no isSingleton.
    expect(mockClient.request).toHaveBeenCalledWith({
      body: {organizationId: 'org-1', slug: 'abc123', title: 'Drop Desk', type: 'coreApp'},
      method: 'POST',
      url: '/applications',
    })
  })

  test('includes visibility on create when set, omits it when unset', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_1'})
    await createApplication({
      organizationId: 'org-1',
      slug: 'abc123',
      title: 'Drop Desk',
      type: 'coreApp',
      visibility: 'unlisted',
    })
    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({visibility: 'unlisted'})

    mockClient.request.mockResolvedValueOnce({id: 'app_2'})
    await createApplication({
      organizationId: 'org-1',
      slug: 'def456',
      title: 'Drop Desk',
      type: 'coreApp',
    })
    expect(mockClient.request.mock.calls[1][0].body).not.toHaveProperty('visibility')
  })

  test('flags a singleton create when isSingleton is set', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_1'})

    await createApplication({
      isSingleton: true,
      organizationId: 'org-1',
      slug: 'dashboard',
      title: 'Dashboard',
      type: 'coreApp',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({isSingleton: true})
  })

  test('includes externalUrl on create when set', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'studio_1'})

    await createApplication({
      externalUrl: 'https://studio.example.com',
      organizationId: 'org-1',
      projectId: 'proj-1',
      slug: 'my-studio',
      title: 'My Studio',
      type: 'studio',
    })

    expect(mockClient.request.mock.calls[0][0].body).toMatchObject({
      externalUrl: 'https://studio.example.com',
    })
  })

  test('sends studio config for a studio create, no workspaces', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'app_1'})

    await createApplication({
      organizationId: 'org-1',
      projectId: 'proj-1',
      slug: 'my-studio',
      title: 'My Studio',
      type: 'studio',
    })

    const {body} = mockClient.request.mock.calls[0][0]
    // Workspaces are deployment data — they ride createDeployment, not create.
    expect(body).toMatchObject({config: {studio: {projectId: 'proj-1'}}, type: 'studio'})
    expect(body).not.toHaveProperty('workspaces')
  })
})

describe('updateApplication', () => {
  test('PATCHes the given mutable fields', async () => {
    mockClient.request.mockResolvedValueOnce(undefined)

    await updateApplication('app_1', {title: 'Drop Desk'})

    expect(getGlobalCliClient).toHaveBeenCalledWith({apiVersion: 'vX', requireUser: true})
    expect(mockClient.request).toHaveBeenCalledWith({
      body: {title: 'Drop Desk'},
      method: 'PATCH',
      url: '/applications/app_1',
    })
  })
})

describe('setApplicationIcon', () => {
  test("PUTs the image as the request body, with the image's Content-Type", async () => {
    mockClient.request.mockResolvedValueOnce({icon: 'https://cdn.sanity.io/icon.png'})
    const image = Buffer.from('png bytes')

    await setApplicationIcon('app_1', {contentType: 'image/png', image})

    expect(mockClient.request).toHaveBeenCalledWith({
      body: image,
      headers: {'Content-Type': 'image/png'},
      method: 'PUT',
      url: '/applications/app_1/icon',
    })
  })
})

describe('removeApplicationIcon', () => {
  test("DELETEs the application's icon", async () => {
    mockClient.request.mockResolvedValueOnce({icon: null})

    await removeApplicationIcon('app_1')

    expect(mockClient.request).toHaveBeenCalledWith({
      method: 'DELETE',
      url: '/applications/app_1/icon',
    })
  })
})

describe('createDeployment', () => {
  test('POSTs a redeploy to the application, no config part', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'})

    await createDeployment({
      applicationId: 'app_1',
      interfaces,
      isAutoUpdating: true,
      mfManifest,
      tarball: tarball(),
      version: '1.2.4',
    })

    const post = mockClient.request.mock.calls[0][0]
    expect(post).toMatchObject({method: 'POST', url: '/applications/app_1/deployments'})

    const fields = appendedFields()
    expect(fields).toContainEqual(['version', '1.2.4'])
    expect(fields).toContainEqual(['isAutoUpdating', 'true'])
    expect(fields).toContainEqual(['interfaces', JSON.stringify(interfaces)])
    expect(fields).toContainEqual(['mfManifest', JSON.stringify(mfManifest)])
    // The server requires every field part to precede the tarball.
    expect(fields.at(-1)?.[0]).toBe('tarball')
    expect(fields.map(([name]) => name)).not.toContain('config')
    expect(fields.map(([name]) => name)).not.toContain('workspaces')
    expect(fields.map(([name]) => name)).not.toContain('access')
  })

  test('includes workspaces as a JSON part when provided', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'})

    await createDeployment({
      applicationId: 'app_1',
      interfaces,
      isAutoUpdating: false,
      mfManifest,
      tarball: tarball(),
      version: '3.0.1',
      workspaces,
    })

    expect(appendedFields()).toContainEqual(['workspaces', JSON.stringify(workspaces)])
  })

  test('includes access as a JSON part when provided', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'})

    await createDeployment({
      access,
      applicationId: 'app_1',
      interfaces,
      isAutoUpdating: false,
      mfManifest,
      tarball: tarball(),
      version: '3.0.1',
    })

    expect(appendedFields()).toContainEqual(['access', JSON.stringify(access)])
  })

  test('omits the access part when the array is empty', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'})

    await createDeployment({
      access: [],
      applicationId: 'app_1',
      interfaces,
      isAutoUpdating: false,
      mfManifest,
      tarball: tarball(),
      version: '3.0.1',
    })

    expect(appendedFields().map(([name]) => name)).not.toContain('access')
  })

  test('sends no tarball for an external deployment', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'dep_1'})

    await createDeployment({
      applicationId: 'studio_1',
      interfaces,
      isAutoUpdating: false,
      mfManifest,
      version: '1.0.0',
    })

    const fields = appendedFields()
    expect(fields).toContainEqual(['mfManifest', JSON.stringify(mfManifest)])
    expect(fields.map(([name]) => name)).not.toContain('tarball')
  })
})

describe('getWorkbenchUrl / getApplicationUrl', () => {
  afterEach(() => vi.unstubAllEnvs())

  const app = {id: 'app-1', organizationId: 'org-1', slug: 'my-app'}

  test('builds production URLs on sanity.run', () => {
    expect(getWorkbenchUrl('org-1')).toBe('https://org-1.sanity.run')
    expect(getApplicationUrl({...app, type: 'coreApp'})).toBe(
      'https://org-1.sanity.run/applications/my-app',
    )
    expect(getApplicationUrl({...app, type: 'studio'})).toBe(
      'https://org-1.sanity.run/studios/my-app',
    )
  })

  test('lowercases the organization id in the host', () => {
    expect(getWorkbenchUrl('oF5P8QpKU')).toBe('https://of5p8qpku.sanity.run')
    expect(getApplicationUrl({...app, organizationId: 'oF5P8QpKU', type: 'studio'})).toBe(
      'https://of5p8qpku.sanity.run/studios/my-app',
    )
  })

  test('builds staging URLs on run.sanity.work', () => {
    vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')
    expect(getWorkbenchUrl('org-1')).toBe('https://org-1.run.sanity.work')
    expect(getApplicationUrl({...app, type: 'coreApp'})).toBe(
      'https://org-1.run.sanity.work/applications/my-app',
    )
  })

  test("uses the organization's host slug in place of its id", () => {
    expect(getWorkbenchUrl('org-1', 'acme')).toBe('https://acme.sanity.run')
    expect(getApplicationUrl({...app, type: 'studio'}, 'acme')).toBe(
      'https://acme.sanity.run/studios/my-app',
    )
  })

  test('uses the organization id when it has no host slug', () => {
    expect(getWorkbenchUrl('org-1', null)).toBe('https://org-1.sanity.run')
    expect(getApplicationUrl({...app, type: 'coreApp'}, null)).toBe(
      'https://org-1.sanity.run/applications/my-app',
    )
  })

  test('falls back to the id for an application without a slug', () => {
    expect(getApplicationUrl({...app, slug: null, type: 'coreApp'})).toBe(
      'https://org-1.sanity.run/applications/app-1',
    )
  })
})
