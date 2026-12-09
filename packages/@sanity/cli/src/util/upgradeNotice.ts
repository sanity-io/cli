import {styleText} from 'node:util'

import {type CliConfig, subdebug} from '@sanity/cli-core'
import {getSanityUrl} from '@sanity/cli-core/util'
import {isWorkbenchApp, isWorkbenchConfig} from '@sanity/workbench-cli'

import {isOrganizationOnDashboard2} from '../services/organizations.js'
import {getAppId} from './appId.js'

const debug = subdebug('upgradeNotice')

/** Listed under `notices` in `--json` output. */
export interface CliNotice {
  code: 'dashboard-app-upgrade-available'
  docs: string
  fix: string
  message: string
  title: string
}

/**
 * The upgrade notice for an app that isn't on `defineApplication`, once its organization
 * has moved to Dashboard 2. `name` defaults to the configured title, then the app ID.
 */
export async function getUpgradeNotice(
  cliConfig: CliConfig,
  name?: string,
): Promise<CliNotice | undefined> {
  const app = cliConfig.app
  const organizationId = app?.organizationId
  if (!organizationId || isWorkbenchApp(app) || isWorkbenchConfig(app)) return undefined

  try {
    if (!(await isOrganizationOnDashboard2(organizationId))) return undefined
  } catch (err) {
    debug('Error reading the Dashboard 2 organization preference', err)
    return undefined
  }

  return {
    code: 'dashboard-app-upgrade-available',
    docs: getSanityUrl('/docs/dashboard-beta/migrate-an-app-sdk-app'),
    fix: 'Move your config to defineApplication and run sanity deploy',
    message:
      'Upgrade this app for better integration with the new dashboard experience and smoother navigation between apps. Upgraded apps can be added as shortcuts on your homepage. The app keeps its ID and slug.',
    title: `Upgrade available for ${name || app?.title || getAppId(cliConfig) || 'this app'}`,
  }
}

export function formatUpgradeNotice(notice: CliNotice): string {
  return (
    `\n${styleText(['bold', 'magenta'], `↑ ${notice.title}`)}\n${notice.message}\n` +
    `To upgrade, ${notice.fix.charAt(0).toLowerCase()}${notice.fix.slice(1)}. Guide: ${notice.docs}`
  )
}
