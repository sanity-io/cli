import {getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {hasOrganizationPermission} from '../organizations.js'

const mockRequest = vi.hoisted(() => vi.fn())

vi.mock(import('@sanity/cli-core'), () => ({
  getGlobalCliClient: vi.fn().mockResolvedValue({request: mockRequest}),
}))

const permission = 'sanity.organization.projects.attach'

afterEach(() => {
  vi.clearAllMocks()
})

describe('hasOrganizationPermission', () => {
  test('checks the requested permission for the authenticated user', async () => {
    mockRequest.mockResolvedValue({data: {[permission]: true}})

    await expect(hasOrganizationPermission('org-123', permission)).resolves.toBe(true)

    expect(getGlobalCliClient).toHaveBeenCalledWith({
      apiVersion: 'v2025-07-11',
      requireUser: true,
    })
    expect(mockRequest).toHaveBeenCalledWith({
      query: {permissions: 'sanity.organization.projects.attach'},
      url: '/access/organization/org-123/user-permissions/me/check',
    })
  })

  test.each([
    {data: {[permission]: false}},
    {data: {'sanity.sdk.applications.deploy': true}},
    {data: {[permission]: 'true'}},
    {},
  ])('returns false for response %j', async (response) => {
    mockRequest.mockResolvedValue(response)

    await expect(hasOrganizationPermission('org-123', permission)).resolves.toBe(false)
  })

  test('propagates API errors', async () => {
    const error = new Error('Unauthorized')
    mockRequest.mockRejectedValue(error)

    await expect(hasOrganizationPermission('org-123', permission)).rejects.toBe(error)
  })
})
