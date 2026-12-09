import {stripVTControlCharacters} from 'node:util'

import {type CliConfig} from '@sanity/cli-core'
import {createTestToken, mockApi} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {workbenchApp} from '../../actions/dev/__tests__/testHelpers.js'
import {formatUpgradeNotice, getUpgradeNotice} from '../upgradeNotice.js'

const organizationId = 'oSyH1iET5'
const legacyApp = {app: {organizationId, title: 'Product Catalog'}} as CliConfig

function mockOrgPreference(apiHost?: string) {
  createTestToken('test-token')
  return mockApi({
    apiHost,
    apiVersion: 'v2026-11-07',
    uri: `/organizations/${organizationId}/preferences/dashboard.dashboard-2-org-opt-in`,
  })
}

describe('getUpgradeNotice', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('returns the notice for an app without defineApplication once its organization has opted in to Dashboard 2', async () => {
    mockOrgPreference().reply(200, {activeValue: true})

    await expect(getUpgradeNotice(legacyApp)).resolves.toStrictEqual({
      code: 'dashboard-app-upgrade-available',
      docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
      fix: 'Move your config to defineApplication and run sanity deploy',
      message:
        'Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.',
      title: 'Upgrade available for Product Catalog',
    })
  })

  test.each([
    {cliConfig: legacyApp, expected: 'Upgrade available for Catalog Admin', name: 'Catalog Admin'},
    {
      cliConfig: {...legacyApp, deployment: {appId: 'q2ajx7cbmfnm3ojhmuyl1lpk'}},
      expected: 'Upgrade available for Product Catalog',
      name: undefined,
    },
    {
      cliConfig: {app: {organizationId}, deployment: {appId: 'q2ajx7cbmfnm3ojhmuyl1lpk'}},
      expected: 'Upgrade available for q2ajx7cbmfnm3ojhmuyl1lpk',
      name: undefined,
    },
    {
      cliConfig: {app: {organizationId}},
      expected: 'Upgrade available for this app',
      name: undefined,
    },
  ])('titles the notice "$expected"', async ({cliConfig, expected, name}) => {
    mockOrgPreference().reply(200, {activeValue: true})

    const notice = await getUpgradeNotice(cliConfig as CliConfig, name)

    expect(notice?.title).toBe(expected)
  })

  test('links the staging guide when SANITY_INTERNAL_ENV is staging', async () => {
    vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')
    mockOrgPreference('https://api.sanity.work').reply(200, {activeValue: true})

    const notice = await getUpgradeNotice(legacyApp)

    expect(notice?.docs).toBe('https://www.sanity.work/docs/dashboard-beta/migrate-an-app-sdk-app')
  })

  test('returns nothing while the organization has not opted in to Dashboard 2', async () => {
    mockOrgPreference().reply(200, {activeValue: false})

    await expect(getUpgradeNotice(legacyApp)).resolves.toBeUndefined()
  })

  test('returns nothing when the preference request fails', async () => {
    mockOrgPreference().reply(403, {message: 'Forbidden'})

    await expect(getUpgradeNotice(legacyApp)).resolves.toBeUndefined()
  })

  test('returns nothing for a defineApplication app, even in an organization on Dashboard 2', async () => {
    mockOrgPreference().optionally().reply(200, {activeValue: true})

    await expect(
      getUpgradeNotice({app: workbenchApp({organizationId})} as CliConfig),
    ).resolves.toBeUndefined()
  })
})

describe('formatUpgradeNotice', () => {
  test('prints the title, the message, and how to upgrade with the guide link', () => {
    const text = formatUpgradeNotice({
      code: 'dashboard-app-upgrade-available',
      docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
      fix: 'Move your config to defineApplication and run sanity deploy',
      message: 'Upgrade this app for better integration with the new dashboard experience.',
      title: 'Upgrade available for Product Catalog',
    })

    expect(stripVTControlCharacters(text)).toBe(
      '\n↑ Upgrade available for Product Catalog\n' +
        'Upgrade this app for better integration with the new dashboard experience.\n' +
        'To upgrade, move your config to defineApplication and run sanity deploy. Guide: https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
    )
  })
})
