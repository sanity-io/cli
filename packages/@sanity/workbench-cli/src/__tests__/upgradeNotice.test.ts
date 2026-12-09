import {stripVTControlCharacters} from 'node:util'

import {type CliConfig, getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {defineApplication} from '../defineApp.js'
import {formatUpgradeNotice, getUpgradeNotice} from '../upgradeNotice.js'

const organizationId = 'oSyH1iET5'
const legacyApp = {app: {organizationId, title: 'Product Catalog'}} as CliConfig

vi.mock(import('@sanity/cli-core'), async (importOriginal) => ({
  ...(await importOriginal()),
  getGlobalCliClient: vi.fn(),
}))

/** Answers only the organization's Dashboard 2 preference, like the preferences API. */
function mockOrgPreference(reply: Error | {activeValue: unknown}) {
  const request = vi.fn(async ({url}: {url: string}) => {
    if (url !== `/organizations/${organizationId}/preferences/dashboard.dashboard-2-org-opt-in`) {
      throw new Error(`Unexpected request to ${url}`)
    }
    if (reply instanceof Error) throw reply

    return reply
  })
  vi.mocked(getGlobalCliClient).mockResolvedValue({request} as never)
  return request
}

describe('getUpgradeNotice', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('returns the notice for an app without defineApplication once its organization has opted in to Dashboard 2', async () => {
    mockOrgPreference({activeValue: true})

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
      cliConfig: {app: {id: 'k3n8pq2xwz4tq9vv', organizationId}},
      expected: 'Upgrade available for k3n8pq2xwz4tq9vv',
      name: undefined,
    },
    {
      cliConfig: {app: {organizationId}},
      expected: 'Upgrade available for this app',
      name: undefined,
    },
  ])('titles the notice "$expected"', async ({cliConfig, expected, name}) => {
    mockOrgPreference({activeValue: true})

    const notice = await getUpgradeNotice(cliConfig as CliConfig, name)

    expect(notice?.title).toBe(expected)
  })

  test('links the staging guide when SANITY_INTERNAL_ENV is staging', async () => {
    vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')
    mockOrgPreference({activeValue: true})

    const notice = await getUpgradeNotice(legacyApp)

    expect(notice?.docs).toBe('https://www.sanity.work/docs/dashboard-beta/migrate-an-app-sdk-app')
  })

  test('returns nothing while the organization has not opted in to Dashboard 2', async () => {
    mockOrgPreference({activeValue: false})

    await expect(getUpgradeNotice(legacyApp)).resolves.toBeUndefined()
  })

  test('returns nothing when the preference request fails', async () => {
    mockOrgPreference(new Error('Forbidden'))

    await expect(getUpgradeNotice(legacyApp)).resolves.toBeUndefined()
  })

  test('returns nothing for a defineApplication app, even in an organization on Dashboard 2', async () => {
    const request = mockOrgPreference({activeValue: true})

    await expect(
      getUpgradeNotice({
        app: defineApplication({organizationId, slug: 'product-catalog', title: 'Product Catalog'}),
      } as unknown as CliConfig),
    ).resolves.toBeUndefined()
    expect(request).not.toHaveBeenCalled()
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
