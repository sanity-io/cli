import {stripVTControlCharacters} from 'node:util'

import {type CliConfig, getGlobalCliClient} from '@sanity/cli-core'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {defineApplication} from '../defineApp.js'
import {getUpgradeNotice} from '../notices.js'

const organizationId = 'oSyH1iET5'
const legacyApp = {app: {organizationId, title: 'Product Catalog'}} as CliConfig
const BENEFITS =
  'Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.'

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

  test('returns the notice and terminal text for an app without defineApplication once its organization has opted in to Dashboard 2', async () => {
    mockOrgPreference({activeValue: true})

    const upgrade = await getUpgradeNotice(legacyApp)

    expect(upgrade?.notice).toStrictEqual({
      code: 'dashboard-app-upgrade-available',
      docs: 'https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
      fix: 'Move your config to defineApplication and run sanity deploy',
      message: `Upgrade available for Product Catalog. ${BENEFITS}`,
    })
    expect(stripVTControlCharacters(upgrade?.text ?? '')).toBe(
      `\n↑ Upgrade available for Product Catalog\n${BENEFITS}\n` +
        'To upgrade, move your config to defineApplication and run sanity deploy. Guide: https://www.sanity.io/docs/dashboard-beta/migrate-an-app-sdk-app',
    )
  })

  test.each([
    {
      application: {id: 'q2ajx7cbmfnm3ojhmuyl1lpk', organizationId, title: 'Catalog Admin'},
      cliConfig: legacyApp,
      expected: 'Upgrade available for Catalog Admin',
    },
    {
      application: {id: 'q2ajx7cbmfnm3ojhmuyl1lpk', organizationId, title: null},
      cliConfig: legacyApp,
      expected: 'Upgrade available for q2ajx7cbmfnm3ojhmuyl1lpk',
    },
    {
      application: undefined,
      cliConfig: {...legacyApp, deployment: {appId: 'q2ajx7cbmfnm3ojhmuyl1lpk'}},
      expected: 'Upgrade available for Product Catalog',
    },
    {
      application: undefined,
      cliConfig: {app: {organizationId}, deployment: {appId: 'q2ajx7cbmfnm3ojhmuyl1lpk'}},
      expected: 'Upgrade available for q2ajx7cbmfnm3ojhmuyl1lpk',
    },
    {
      application: undefined,
      cliConfig: {app: {id: 'k3n8pq2xwz4tq9vv', organizationId}},
      expected: 'Upgrade available for k3n8pq2xwz4tq9vv',
    },
    {
      application: undefined,
      cliConfig: {app: {organizationId}},
      expected: 'Upgrade available for this app',
    },
  ])('titles the notice "$expected"', async ({application, cliConfig, expected}) => {
    mockOrgPreference({activeValue: true})

    const upgrade = await getUpgradeNotice(cliConfig as CliConfig, application)

    expect(upgrade?.notice.message).toBe(`${expected}. ${BENEFITS}`)
  })

  test("reads the deployed application's organization over the configured one", async () => {
    mockOrgPreference({activeValue: true})

    const upgrade = await getUpgradeNotice({app: {organizationId: 'oOtherOrg1'}} as CliConfig, {
      id: 'q2ajx7cbmfnm3ojhmuyl1lpk',
      organizationId,
      title: 'Product Catalog',
    })

    expect(upgrade?.notice.message).toBe(`Upgrade available for Product Catalog. ${BENEFITS}`)
  })

  test('links the staging guide when SANITY_INTERNAL_ENV is staging', async () => {
    vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')
    mockOrgPreference({activeValue: true})

    const upgrade = await getUpgradeNotice(legacyApp)

    expect(upgrade?.notice.docs).toBe(
      'https://www.sanity.work/docs/dashboard-beta/migrate-an-app-sdk-app',
    )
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
