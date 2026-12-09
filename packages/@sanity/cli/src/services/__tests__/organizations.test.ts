import {createTestToken, mockApi} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {isOrganizationOnDashboard2} from '../organizations.js'

describe('isOrganizationOnDashboard2', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    {activeValue: true, expected: true},
    {activeValue: false, expected: false},
    {activeValue: 'true', expected: false},
  ])(
    'reads $activeValue from the dashboard-2-org-opt-in preference as $expected',
    async ({activeValue, expected}) => {
      createTestToken('test-token')
      mockApi({
        apiVersion: 'v2026-11-07',
        uri: '/organizations/oSyH1iET5/preferences/dashboard.dashboard-2-org-opt-in',
      }).reply(200, {
        activeLevel: 'organization',
        activeValue,
        key: 'dashboard.dashboard-2-org-opt-in',
      })

      await expect(isOrganizationOnDashboard2('oSyH1iET5')).resolves.toBe(expected)
    },
  )
})
