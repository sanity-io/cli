import {getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  createDeployment,
  createUserApplication,
  deleteUserApplication,
  getUserApplication,
  getUserApplications,
  updateUserApplication,
} from '../userApplications.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getGlobalCliClient: vi.fn(),
  }
})

const mockClient = {
  request: vi.fn(),
}

beforeEach(() => {
  vi.mocked(getGlobalCliClient).mockResolvedValue(mockClient as never)
})

afterEach(() => {
  vi.clearAllMocks()
})

const apiStudio = {
  config: {studio: {projectId: 'test-project'}},
  createdAt: '2026-01-01T00:00:00.000Z',
  externalUrl: null,
  id: '123',
  organizationId: 'org-1',
  slug: 'my-host',
  title: 'My Studio',
  type: 'studio' as const,
  updatedAt: '2026-01-02T00:00:00.000Z',
  visibility: 'unlisted' as const,
}

const apiExternalStudio = {
  ...apiStudio,
  externalUrl: 'https://studio.example.com',
  id: '456',
  slug: null,
}

const apiCoreApp = {
  createdAt: '2026-01-01T00:00:00.000Z',
  externalUrl: null,
  id: '789',
  organizationId: 'org-1',
  slug: 'my-app',
  title: 'My App',
  type: 'coreApp' as const,
  updatedAt: '2026-01-02T00:00:00.000Z',
  visibility: 'default' as const,
}

const studioApplication = {
  appHost: 'my-host',
  createdAt: apiStudio.createdAt,
  dashboardStatus: 'unlisted',
  id: '123',
  organizationId: 'org-1',
  projectId: 'test-project',
  title: 'My Studio',
  type: 'studio',
  updatedAt: apiStudio.updatedAt,
  urlType: 'internal',
}

describe('getUserApplication', () => {
  test('reads the experimental applications API without its version warning', async () => {
    mockClient.request.mockResolvedValueOnce(apiStudio)

    await getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'})

    expect(getGlobalCliClient).toHaveBeenCalledWith({
      apiVersion: 'vX',
      ignoreWarnings: expect.any(RegExp),
      requireUser: true,
    })
  })

  test('queries by application id for studio app', async () => {
    mockClient.request.mockResolvedValueOnce(apiStudio)

    const app = await getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.studio'},
      url: '/projects/test-project/applications/123',
    })
    expect(app).toEqual(studioApplication)
  })

  test('returns null when the studio is not found in the project', async () => {
    mockClient.request.mockRejectedValueOnce({statusCode: 404})

    const app = await getUserApplication({appId: '123', isSdkApp: false, projectId: 'other'})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.studio'},
      url: '/projects/other/applications/123',
    })
    expect(app).toBeNull()
  })

  test('queries by application id for SDK app', async () => {
    mockClient.request.mockResolvedValueOnce(apiCoreApp)

    const app = await getUserApplication({appId: '789', isSdkApp: true})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.studio'},
      url: '/applications/789',
    })
    expect(app).toEqual({
      appHost: 'my-app',
      createdAt: apiCoreApp.createdAt,
      dashboardStatus: 'default',
      id: '789',
      organizationId: 'org-1',
      projectId: null,
      title: 'My App',
      type: 'coreApp',
      updatedAt: apiCoreApp.updatedAt,
      urlType: 'internal',
    })
  })

  test('maps an empty title to null', async () => {
    mockClient.request.mockResolvedValueOnce({...apiStudio, title: ''})

    const app = await getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'})

    expect(app?.title).toBeNull()
  })

  test('returns null when the studio id belongs to an SDK app', async () => {
    mockClient.request.mockResolvedValueOnce(apiCoreApp)

    const app = await getUserApplication({appId: '789', isSdkApp: false, projectId: 'test-project'})

    expect(app).toBeNull()
  })

  test('uses the external URL as the host when an application has both a slug and an external URL', async () => {
    mockClient.request.mockResolvedValueOnce({
      ...apiStudio,
      externalUrl: 'https://studio.example.com',
    })

    const app = await getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'})

    expect(app).toMatchObject({
      appHost: 'https://studio.example.com',
      urlType: 'external',
    })
  })

  test('returns null when the SDK app id belongs to a studio', async () => {
    mockClient.request.mockResolvedValueOnce(apiStudio)

    const app = await getUserApplication({appId: '123', isSdkApp: true})

    expect(app).toBeNull()
  })

  test('queries by slug when the host is a hosted studio slug', async () => {
    mockClient.request.mockResolvedValueOnce({data: [apiStudio]})

    const app = await getUserApplication({
      appHost: 'my-host',
      isSdkApp: false,
      projectId: 'test-project',
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        slug: 'my-host',
        type: 'studio',
      },
      url: '/projects/test-project/applications',
    })
    expect(app).toEqual(studioApplication)
  })

  test('queries by external URL when the host is a URL', async () => {
    mockClient.request.mockResolvedValueOnce({data: [apiExternalStudio]})

    const app = await getUserApplication({
      appHost: 'https://studio.example.com',
      isSdkApp: false,
      projectId: 'test-project',
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {
        externalUrl: 'https://studio.example.com',
        include: 'config.studio',
        legacy: 'only',
        limit: 'none',
        type: 'studio',
      },
      url: '/projects/test-project/applications',
    })
    expect(app).toMatchObject({
      appHost: 'https://studio.example.com',
      id: '456',
      urlType: 'external',
    })
  })

  test('returns null when no application matches the host', async () => {
    mockClient.request.mockResolvedValueOnce({data: []})

    const app = await getUserApplication({
      appHost: 'missing',
      isSdkApp: false,
      projectId: 'test-project',
    })

    expect(app).toBeNull()
  })

  test("finds the project's default studio when no id or host is given", async () => {
    const defaultStudio = {
      ...apiStudio,
      config: {studio: {isDefaultForDeployment: true, projectId: 'test-project'}},
      id: 'default',
    }
    mockClient.request.mockResolvedValueOnce({data: [apiStudio, defaultStudio]})

    const app = await getUserApplication({isSdkApp: false, projectId: 'test-project'})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      url: '/projects/test-project/applications',
    })
    expect(app?.id).toBe('default')
  })

  test('returns null when the project has no default studio', async () => {
    mockClient.request.mockResolvedValueOnce({data: [apiStudio]})

    const app = await getUserApplication({isSdkApp: false, projectId: 'test-project'})

    expect(app).toBeNull()
  })

  test('returns null on 404 error', async () => {
    const error = new Error('not found') as Error & {statusCode: number}
    error.statusCode = 404
    mockClient.request.mockRejectedValueOnce(error)

    const app = await getUserApplication({appId: '404', isSdkApp: false, projectId: 'test-project'})

    expect(app).toBeNull()
  })

  test('rethrows on other errors', async () => {
    const error = new Error('oops')
    mockClient.request.mockRejectedValueOnce(error)

    await expect(
      getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'}),
    ).rejects.toThrow('oops')
  })
})

describe('getUserApplications', () => {
  test('lists the studios in a project', async () => {
    mockClient.request.mockResolvedValueOnce({data: [apiStudio, apiExternalStudio]})

    const apps = await getUserApplications({appType: 'studio', projectId: 'test-project'})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {include: 'config.studio', legacy: 'only', limit: 'none', type: 'studio'},
      url: '/projects/test-project/applications',
    })
    expect(apps.map(({id, urlType}) => ({id, urlType}))).toEqual([
      {id: '123', urlType: 'internal'},
      {id: '456', urlType: 'external'},
    ])
  })

  test('lists the SDK apps in an organization', async () => {
    mockClient.request.mockResolvedValueOnce({data: [apiCoreApp]})

    const apps = await getUserApplications({appType: 'coreApp', organizationId: 'org-1'})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {legacy: 'only', limit: 'none', organizationId: 'org-1', type: 'coreApp'},
      url: '/applications',
    })
    expect(apps).toMatchObject([{id: '789', organizationId: 'org-1', type: 'coreApp'}])
  })

  test('rethrows a 403 when listing SDK apps', async () => {
    const error = new Error('forbidden') as Error & {statusCode: number}
    error.statusCode = 403
    mockClient.request.mockRejectedValueOnce(error)

    await expect(
      getUserApplications({appType: 'coreApp', organizationId: 'org-1'}),
    ).rejects.toThrow('forbidden')
  })

  test('returns null for other errors when listing SDK apps', async () => {
    mockClient.request.mockRejectedValueOnce(new Error('oops'))

    const apps = await getUserApplications({appType: 'coreApp', organizationId: 'org-1'})

    expect(apps).toBeNull()
  })
})

describe('deleteUserApplication', () => {
  test('sends DELETE to the applications endpoint on the experimental version', async () => {
    vi.mocked(mockClient.request).mockResolvedValueOnce(undefined)

    await deleteUserApplication({applicationId: '123'})

    expect(getGlobalCliClient).toHaveBeenCalledWith(
      expect.objectContaining({apiVersion: 'vX', requireUser: true}),
    )
    expect(mockClient.request).toHaveBeenCalledWith({
      method: 'DELETE',
      url: '/applications/123',
    })
  })

  test('ignores both clauses of the experimental API version warning', async () => {
    vi.mocked(mockClient.request).mockResolvedValueOnce(undefined)

    await deleteUserApplication({applicationId: '123'})

    const {ignoreWarnings} = vi.mocked(getGlobalCliClient).mock.calls[0][0] as {
      ignoreWarnings: RegExp
    }
    expect(ignoreWarnings.test('This is an experimental API version')).toBe(true)
    expect(ignoreWarnings.test('which will change without warning')).toBe(true)
    expect(ignoreWarnings.test('Some other warning')).toBe(false)
  })
})

describe('createUserApplication', () => {
  test('sends POST with urlType for external studio', async () => {
    const result = {appHost: 'https://studio.example.com', id: 'new-id', urlType: 'external'}
    mockClient.request.mockResolvedValueOnce(result)

    const app = await createUserApplication({
      appType: 'studio',
      body: {
        appHost: 'https://studio.example.com',
        type: 'studio',
        urlType: 'external',
      },
      projectId: 'test-project',
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      body: {
        appHost: 'https://studio.example.com',
        type: 'studio',
        urlType: 'external',
      },
      method: 'POST',
      query: {appType: 'studio'},
      url: '/projects/test-project/user-applications',
    })
    expect(app).toBe(result)
  })

  test('sends POST with organizationId for core app', async () => {
    const result = {appHost: 'my-app', id: 'new-core-id', urlType: 'internal'}
    mockClient.request.mockResolvedValueOnce(result)

    const app = await createUserApplication({
      appType: 'coreApp',
      body: {
        appHost: 'my-app',
        type: 'coreApp',
        urlType: 'internal',
      },
      organizationId: 'org-123',
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      body: {
        appHost: 'my-app',
        type: 'coreApp',
        urlType: 'internal',
      },
      method: 'POST',
      query: {appType: 'coreApp', organizationId: 'org-123'},
      url: '/user-applications',
    })
    expect(app).toBe(result)
  })

  test('forwards dashboardStatus in the body when provided', async () => {
    mockClient.request.mockResolvedValueOnce({id: 'new-core-id'})

    await createUserApplication({
      appType: 'coreApp',
      body: {appHost: 'my-app', dashboardStatus: 'unlisted', type: 'coreApp', urlType: 'internal'},
      organizationId: 'org-123',
    })

    expect(mockClient.request).toHaveBeenCalledWith(
      expect.objectContaining({body: expect.objectContaining({dashboardStatus: 'unlisted'})}),
    )
  })
})

describe('createDeployment', () => {
  test('sends manifest without tarball for external deploy', async () => {
    const manifest = {
      buildId: '"123"',
      bundleVersion: '3.0.0',
      createdAt: '2024-01-01T00:00:00.000Z',
      workspaces: [
        {
          basePath: '/',
          dataset: 'prod',
          name: 'default',
          projectId: 'proj-123',
          schemaDescriptorId: 'desc-1',
          title: 'Test',
        },
      ],
    }

    mockClient.request.mockResolvedValueOnce({location: 'https://studio.example.com'})

    const result = await createDeployment({
      applicationId: 'app-123',
      isApp: false,
      isAutoUpdating: false,
      manifest,
      projectId: 'proj-123',
      version: '3.0.0',
    })

    expect(result).toEqual({location: 'https://studio.example.com'})
    expect(mockClient.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: 'POST',
        query: {appType: 'studio'},
        url: '/projects/proj-123/user-applications/app-123/deployments',
      }),
    )
  })

  test('sends manifest and tarball for internal deploy', async () => {
    const {createGzip} = await import('node:zlib')
    const {PassThrough} = await import('node:stream')

    const manifest = {
      buildId: '"123"',
      bundleVersion: '3.0.0',
      createdAt: '2024-01-01T00:00:00.000Z',
      workspaces: [
        {
          basePath: '/',
          dataset: 'prod',
          name: 'default',
          projectId: 'proj-123',
          schemaDescriptorId: 'desc-1',
          title: 'Test',
        },
      ],
    }

    const tarball = new PassThrough().pipe(createGzip())

    mockClient.request.mockResolvedValueOnce({location: 'https://test.sanity.studio'})

    const result = await createDeployment({
      applicationId: 'app-123',
      isApp: false,
      isAutoUpdating: true,
      manifest,
      projectId: 'proj-123',
      tarball,
      version: '3.0.0',
    })

    expect(result).toEqual({location: 'https://test.sanity.studio'})

    // Verify the request was made with headers from FormData (multipart)
    expect(mockClient.request).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: expect.objectContaining({
          'content-type': expect.stringContaining('multipart/form-data'),
        }),
        method: 'POST',
      }),
    )
  })
})

describe('updateUserApplication', () => {
  test('sends PATCH request with body and appType', async () => {
    const updated = {
      appHost: 'my-host',
      id: '123',
      title: 'New Title',
      type: 'coreApp' as const,
    }
    mockClient.request.mockResolvedValueOnce(updated)

    const result = await updateUserApplication({
      applicationId: '123',
      appType: 'coreApp',
      body: {title: 'New Title'},
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      body: {title: 'New Title'},
      method: 'PATCH',
      query: {appType: 'coreApp'},
      url: '/user-applications/123',
    })
    expect(result).toBe(updated)
  })

  test('sends dashboardStatus in the PATCH body', async () => {
    mockClient.request.mockResolvedValueOnce({id: '123'})

    await updateUserApplication({
      applicationId: '123',
      appType: 'coreApp',
      body: {dashboardStatus: 'unlisted'},
    })

    expect(mockClient.request).toHaveBeenCalledWith(
      expect.objectContaining({body: {dashboardStatus: 'unlisted'}}),
    )
  })
})
