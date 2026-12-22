import {type CliConfig} from '@sanity/cli-core'

import {isWorkbenchApp, resolveAppTitle} from '../../defineApp.js'
import {resolveWorkbenchConfig} from '../../resolveWorkbenchConfig.js'
import {fetchDevSummaryDetails, formatLocalVersion} from '../dev/devSummary.js'
import {formatSummary} from '../summary.js'

const CONFIG_TITLES = {
  dashboard: 'Dashboard configuration',
  'media-library': 'Media Library configuration',
}

/** Starts the organization and deployment lookup beside a `sanity build`; `undefined` outside the Dashboard. */
export function startBuildSummary({
  cliConfig,
  isApp,
}: {
  cliConfig: CliConfig
  isApp: boolean
}): (() => Promise<string>) | undefined {
  const app = isWorkbenchApp(cliConfig.app) ? cliConfig.app : undefined
  const config = resolveWorkbenchConfig(cliConfig)
  const title = app ? resolveAppTitle(app) : config && CONFIG_TITLES[config.appType]
  if (!title) return undefined

  const startedAt = Date.now()
  const organizationId = cliConfig.app?.organizationId
  const details = fetchDevSummaryDetails({
    idOrSlug: app && (cliConfig.deployment?.appId ?? app.slug),
    organizationId,
  })

  return async () => {
    const durationMs = Date.now() - startedAt
    const {deployment, organizationName} = await details

    return formatSummary({
      durationMs,
      heading: `${title} built`,
      isApp,
      organization: organizationName ?? organizationId,
      title: app && title,
      version: formatLocalVersion('local build', deployment),
    })
  }
}
