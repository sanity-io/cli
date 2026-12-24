import {getGlobalCliClient} from '@sanity/cli-core'

// From this version `slug` is the org's host slug: `null` when the org has none or can't use one.
const ORGANIZATIONS_API_VERSION = 'v2026-11-27'
const PREFERENCES_API_VERSION = 'v2026-11-07'

export async function getOrganization(
  organizationId: string,
  signal?: AbortSignal,
): Promise<{name: string; slug: string | null}> {
  const client = await getGlobalCliClient({
    apiVersion: ORGANIZATIONS_API_VERSION,
    requireUser: true,
  })

  return client.request({signal, url: `/organizations/${organizationId}`})
}

/**
 * Whether an organization has switched every member to Dashboard 2, read from its preferences
 */
export async function isOrganizationOnDashboard2(
  organizationId: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const client = await getGlobalCliClient({
    apiVersion: PREFERENCES_API_VERSION,
    requireUser: true,
  })

  const {activeValue} = await client.request<{activeValue: unknown}>({
    signal,
    url: `/organizations/${organizationId}/preferences/dashboard.dashboard-2-org-opt-in`,
  })

  return activeValue === true
}
