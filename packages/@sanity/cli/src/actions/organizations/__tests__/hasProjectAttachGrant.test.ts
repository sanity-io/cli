import {afterEach, describe, expect, test, vi} from 'vitest'

import {hasOrganizationPermission} from '../../../services/organizations.js'
import {hasProjectAttachGrant} from '../hasProjectAttachGrant.js'

const mockDebug = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', () => ({
  subdebug: () => mockDebug,
}))
vi.mock(import('../../../services/organizations.js'), () => ({
  hasOrganizationPermission: vi.fn(),
}))

afterEach(() => {
  vi.clearAllMocks()
})

describe('hasProjectAttachGrant', () => {
  test.each([true, false])('returns the permission check result %s', async (allowed) => {
    vi.mocked(hasOrganizationPermission).mockResolvedValue(allowed)

    await expect(hasProjectAttachGrant('org-123')).resolves.toBe(allowed)
    expect(hasOrganizationPermission).toHaveBeenCalledWith(
      'org-123',
      'sanity.organization.projects.attach',
    )
  })

  test('logs denied organization access on 401', async () => {
    vi.mocked(hasOrganizationPermission).mockRejectedValue(
      Object.assign(new Error('Unauthorized'), {statusCode: 401}),
    )

    await expect(hasProjectAttachGrant('org-123')).resolves.toBe(false)
    expect(mockDebug).toHaveBeenCalledWith('No access to organization %s (401)', 'org-123')
  })

  test.each([
    {error: new Error('Request failed'), message: 'Request failed'},
    {error: 'Request failed', message: 'Request failed'},
    {error: null, message: null},
  ])('logs other errors and returns false for $error', async ({error, message}) => {
    vi.mocked(hasOrganizationPermission).mockRejectedValue(error)

    await expect(hasProjectAttachGrant('org-123')).resolves.toBe(false)
    expect(mockDebug).toHaveBeenCalledWith(
      'Error checking grants for organization %s: %s',
      'org-123',
      message,
    )
  })
})
