import {getGlobalCliClient} from '@sanity/cli-core'
import {describe, expect, test, vi} from 'vitest'

import {isOrganizationOnDashboard2} from '../organizations.js'

vi.mock(import('@sanity/cli-core'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalCliClient: vi.fn(),
}))

describe('isOrganizationOnDashboard2', () => {
  test.each([
    {activeValue: true, expected: true},
    {activeValue: false, expected: false},
    {activeValue: 'true', expected: false},
  ])(
    'reads $activeValue from the dashboard-2-org-opt-in preference as $expected',
    async ({activeValue, expected}) => {
      const request = vi.fn(async () => ({activeValue}))
      vi.mocked(getGlobalCliClient).mockResolvedValue({request} as never)

      await expect(isOrganizationOnDashboard2('oSyH1iET5')).resolves.toBe(expected)

      expect(getGlobalCliClient).toHaveBeenCalledWith({
        apiVersion: 'v2026-11-07',
        requireUser: true,
      })
      expect(request).toHaveBeenCalledWith({
        timeout: 3000,
        url: '/organizations/oSyH1iET5/preferences/dashboard.dashboard-2-org-opt-in',
      })
    },
  )
})
