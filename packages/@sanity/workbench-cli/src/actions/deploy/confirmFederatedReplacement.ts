import {exitCodes, getGlobalCliClient, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {APP_WORKBENCH_API_VERSION} from '../../services/apiVersion.js'

/**
 * Warns, and confirms unless `yes`, before a federated deploy replaces an application with no `mfManifest`.
 * @internal
 */
export async function confirmFederatedReplacement({
  applicationId,
  output,
  warn,
  yes,
}: {
  applicationId: string
  output: Output
  warn: (message: string) => void
  yes: boolean
}): Promise<void> {
  const client = await getGlobalCliClient({
    apiVersion: APP_WORKBENCH_API_VERSION,
    requireUser: true,
  })
  const application: {config?: {mfManifest?: unknown}; organizationId: string; title: string} =
    await client.request({
      query: {include: 'config.mfManifest'},
      url: `/applications/${applicationId}`,
    })

  if (application.config?.mfManifest) return

  warn(
    `"${application.title}" is deployed without defineApplication, and this deploy replaces it. ` +
      `Check that organization ${application.organizationId} uses only the Dashboard beta. ` +
      `To undo, deploy the previous version of "${application.title}" again. ` +
      'In CI, pass --yes to deploy without this confirmation.',
  )

  if (yes) return

  const proceed = await confirm({
    default: false,
    message: `Replace "${application.title}" with this defineApplication app?`,
  })

  if (!proceed) {
    output.error(`Deploy cancelled. "${application.title}" is unchanged.`, {
      exit: exitCodes.USER_ABORT,
    })
  }
}
