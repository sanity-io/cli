import {styleText} from 'node:util'

import {type CliConfig, subdebug} from '@sanity/cli-core'
import {getSanityUrl} from '@sanity/cli-core/util'

import {SUMMARY_LOOKUP_TIMEOUT_MS} from './actions/summary.js'
import {isWorkbenchApp, isWorkbenchConfig} from './defineApp.js'
import {isOrganizationOnDashboard2} from './services/organizations.js'

const debug = subdebug('upgradeNotice')

const UPGRADE_BENEFITS =
  'Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.'

/** Listed under `notices` in `--json` output. */
export interface CliNotice {
  code: 'dashboard-app-upgrade-available'
  docs: string
  fix: string
  message: string
}

/**
 * The upgrade notice for an app that isn't on `defineApplication`, once its organization
 * has moved to Dashboard 2: `notice` for `--json` output, `text` for the terminal.
 * `application` is the deployed application, which takes precedence over the config.
 */
export async function getUpgradeNotice(
  cliConfig: CliConfig,
  application?: {id: string; organizationId: string; title: string | null},
): Promise<{notice: CliNotice; text: string} | undefined> {
  const app = cliConfig.app
  const organizationId = application?.organizationId ?? app?.organizationId
  if (!organizationId || isWorkbenchApp(app) || isWorkbenchConfig(app)) return undefined

  const signal = AbortSignal.timeout(SUMMARY_LOOKUP_TIMEOUT_MS)

  try {
    if (!(await isOrganizationOnDashboard2(organizationId, signal))) return undefined
  } catch (err) {
    debug('Error reading the Dashboard 2 organization preference', err)
    return undefined
  }

  const title = `Upgrade available for ${application?.title || application?.id || app?.title || cliConfig.deployment?.appId || app?.id || 'this app'}`
  const docs = getSanityUrl('/docs/dashboard-beta/migrate-an-app-sdk-app')
  const fix = 'Move your config to defineApplication and run sanity deploy'

  return {
    notice: {
      code: 'dashboard-app-upgrade-available',
      docs,
      fix,
      message: `${title}. ${UPGRADE_BENEFITS}`,
    },
    text:
      `\n${styleText(['bold', 'magenta'], `↑ ${title}`)}\n${UPGRADE_BENEFITS}\n` +
      `To upgrade, ${fix.charAt(0).toLowerCase()}${fix.slice(1)}. Guide: ${docs}`,
  }
}
