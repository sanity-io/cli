import {getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {
  createDeployment,
  createUserApplication,
  deleteUserApplication,
  getUserApplication,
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

describe('getUserApplication', () => {
  test('queries by application id for studio app', async () => {
    const result = {appHost: 'my-host', id: '123'}
    mockClient.request.mockResolvedValueOnce(result)

    const app = await getUserApplication({appId: '123', isSdkApp: false, projectId: 'test-project'})

    expect(mockClient.request).toHaveBeenCalledWith({
      url: '/projects/test-project/user-applications/123',
    })
    expect(app).toBe(result)
  })

  test('queries by application id for SDK app', async () => {
    const result = {appHost: 'my-host', id: '123'}
    mockClient.request.mockResolvedValueOnce(result)

    const app = await getUserApplication({appId: '123', isSdkApp: true})

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {appType: 'coreApp'},
      url: '/user-applications/123',
    })
    expect(app).toBe(result)
  })

  test('queries by host when no id is given for studio app', async () => {
    const result = {appHost: 'my-host', id: '123'}
    mockClient.request.mockResolvedValueOnce(result)

    const app = await getUserApplication({
      appHost: 'my-host',
      isSdkApp: false,
      projectId: 'test-project',
    })

    expect(mockClient.request).toHaveBeenCalledWith({
      query: {appHost: 'my-host', appType: 'studio'},
      url: '/projects/test-project/user-applications',
    })
    expect(app).toBe(result)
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
