import {exitCodes, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {getApplication} from '../../services/applications.js'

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
  const application = await getApplication(applicationId, 'config.mfManifest')

  if (!application || application.config?.mfManifest) return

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
