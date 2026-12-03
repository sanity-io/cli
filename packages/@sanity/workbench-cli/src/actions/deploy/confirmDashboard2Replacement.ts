import {exitCodes, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'

import {getApplication} from '../../services/applications.js'

/**
 * Warns, and confirms unless `yes`, before a federated deploy replaces an application with no `mfManifest`.
 * @internal
 */
export async function confirmDashboard2Replacement({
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
    `"${application.title}" was deployed for the previous Dashboard. ` +
      'This deploy replaces it with a version that only opens in the new Dashboard. ' +
      `Members of organization ${application.organizationId} who use the previous Dashboard can no longer open it. ` +
      'Pass --yes to skip this confirmation.',
  )

  if (yes) return

  const proceed = await confirm({
    default: false,
    message: `Replace "${application.title}" with a version for the new Dashboard?`,
  })

  if (!proceed) {
    output.error(`Deploy cancelled. "${application.title}" is unchanged.`, {
      exit: exitCodes.USER_ABORT,
    })
  }
}
