import {getGlobalCliClient, getProjectCliClient} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {httpError} from '../../../test/helpers/httpError.js'
import {
  getProjectById,
  getProjectClaimStatus,
  projectExists,
  PROJECTS_API_VERSION,
} from '../projects.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => {
  const actual = await importOriginal()
  return {
    ...actual,
    getGlobalCliClient: vi.fn(),
    getProjectCliClient: vi.fn(),
  }
})

const mockClient = {
  projects: {
    getById: vi.fn(),
  },
  request: vi.fn(),
}

const mockGetProjectCliClient = vi.mocked(getProjectCliClient)

beforeEach(() => {
  mockGetProjectCliClient.mockResolvedValue(mockClient as never)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('#getProjectById', () => {
  test('calls client.projects.getById with correct parameters', async () => {
    const mockProject = {displayName: 'Test Project', id: 'test-project'}
    mockClient.projects.getById.mockResolvedValue(mockProject)

    const result = await getProjectById('test-project')

    expect(mockGetProjectCliClient).toHaveBeenCalledWith({
      apiVersion: PROJECTS_API_VERSION,
      projectId: 'test-project',
      requireUser: true,
    })
    expect(mockClient.projects.getById).toHaveBeenCalledWith('test-project')
    expect(result).toBe(mockProject)
  })
})

describe('#projectExists', () => {
  beforeEach(() => {
    vi.mocked(getGlobalCliClient).mockResolvedValue(mockClient as never)
  })

  test('verifies the returned ID on the global API', async () => {
    mockClient.projects.getById.mockResolvedValueOnce({id: 'project-123'})
    await expect(projectExists('project-123')).resolves.toBe(true)
    expect(getGlobalCliClient).toHaveBeenCalledWith({
      apiVersion: PROJECTS_API_VERSION,
      requireUser: true,
    })
    expect(getProjectCliClient).not.toHaveBeenCalled()
  })

  test('checks resource names as a single path segment and accepts only a 404 as missing', async () => {
    mockClient.projects.getById.mockRejectedValueOnce(httpError(404))
    await expect(projectExists('team/site')).resolves.toBe(false)
    expect(mockClient.projects.getById).toHaveBeenCalledWith('team%2Fsite')
  })

  test('rejects a response for another project', async () => {
    mockClient.projects.getById.mockResolvedValueOnce({id: 'unrelated'})
    await expect(projectExists('project1')).rejects.toThrow('Unexpected project ID')
  })

  test.each([httpError(401), httpError(403), httpError(503), new Error('Offline')])(
    'propagates verification failures (%s)',
    async (cause) => {
      mockClient.projects.getById.mockRejectedValueOnce(cause)
      await expect(projectExists('project1')).rejects.toBe(cause)
    },
  )
})

describe('#getProjectClaimStatus', () => {
  test.each([
    ['project-scoped role', [{name: 'anonymous-robot'}]],
    ['global role matching project', [{name: 'anonymous-robot', resourceId: 'test-project'}]],
  ])('reports unclaimed from %s', async (_, roles) => {
    mockClient.request.mockResolvedValue({roles})

    await expect(getProjectClaimStatus('test-project', 'robot-token')).resolves.toBe('unclaimed')
    expect(mockGetProjectCliClient).toHaveBeenCalledWith({
      apiVersion: 'v2026-11-24',
      projectId: 'test-project',
      requireUser: true,
      token: 'robot-token',
    })
    expect(mockClient.request).toHaveBeenCalledWith({
      query: {includeRoles: 'true'},
      url: '/users/me',
    })
  })

  test.each([
    ['another role', [{name: 'editor'}]],
    [
      'anonymous-robot for another project',
      [{name: 'anonymous-robot', resourceId: 'other-project'}],
    ],
  ])('reports claimed for %s', async (_, roles) => {
    mockClient.request.mockResolvedValue({roles})

    await expect(getProjectClaimStatus('test-project', 'robot-token')).resolves.toBe('claimed')
  })

  test.each([
    ['missing roles', {}],
    ['null roles', {roles: null}],
    ['empty roles', {roles: []}],
  ])('reports unknown for %s', async (_, response) => {
    mockClient.request.mockResolvedValue(response)

    await expect(getProjectClaimStatus('test-project', 'robot-token')).resolves.toBe('unknown')
  })

  test.each([
    ['401 error', Object.assign(new Error('Unauthorized'), {statusCode: 401})],
    ['network error', new Error('offline')],
  ])('reports %s as unknown', async (_, error) => {
    mockClient.request.mockRejectedValue(error)

    await expect(getProjectClaimStatus('test-project', 'robot-token')).resolves.toBe('unknown')
  })
})
