import {styleText} from 'node:util'

import {
  getAppEnvironmentVariables,
  warnAboutLegacyEnvironmentVariables,
} from '@sanity/cli-build/_internal/env'
import {exitCodes} from '@sanity/cli-core'
import {
  isWorkbenchApp as determineIsWorkbenchApp,
  isWorkbenchConfig as determineIsWorkbenchConfig,
} from '@sanity/workbench-cli'
import {type DevSummary} from '@sanity/workbench-cli/dev'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'

import {startDevServer} from '../../../server/devServer.js'
import {gracefulServerDeath} from '../../../server/gracefulServerDeath.js'
import {devDebug} from '../devDebug.js'
import {type DevActionOptions, type StartDevServerResult} from '../types.js'
import {getDashboardAppURL} from './getDashboardAppUrl.js'
import {getDevServerConfig} from './getDevServerConfig.js'

export async function startAppDevServer(options: DevActionOptions): Promise<StartDevServerResult> {
  const {cliConfig, flags, httpPort, output, quiet, workDir} = options

  // A config (the Media Library) surfaces through the workbench, not the
  // dashboard, so it takes the same path as an app here.
  const isWorkbenchApp =
    determineIsWorkbenchApp(cliConfig?.app) || determineIsWorkbenchConfig(cliConfig?.app)

  // Workbench apps don't load through the dashboard, so the flag has no
  // meaning for them and is ignored.
  if (!isWorkbenchApp && !flags['load-in-dashboard']) {
    output.warn(`Apps cannot run without the Sanity dashboard`)
    output.warn(`Starting dev server with the --load-in-dashboard flag set to true`)
  }

  let organizationId: string | undefined
  if (cliConfig && 'app' in cliConfig && cliConfig.app?.organizationId) {
    organizationId = cliConfig.app.organizationId
  }

  if (!organizationId) {
    output.error(`Apps require an organization ID (orgId) specified in your sanity.cli.ts file`, {
      exit: exitCodes.RUNTIME_ERROR,
    })
    return {reason: 'missing-organization-id', started: false}
  }

  const config = getDevServerConfig({cliConfig, flags, httpPort, output, workDir})

  warnAboutLegacyEnvironmentVariables(output, getAppEnvironmentVariables(), 'app')

  try {
    if (!quiet) output.log('Starting dev server')

    const startTime = Date.now()
    const upgradeNotice = getUpgradeNotice(cliConfig)
    const appTitle = cliConfig && 'app' in cliConfig ? cliConfig.app?.title : undefined
    const {close, server, url} = await startDevServer({
      ...config,
      appTitle,
      isApp: true,
    })

    const serverUrl = new URL(url).origin
    const summary: DevSummary = {
      durationMs: Date.now() - startTime,
      notices: [],
      organizationId,
      serverUrl,
      title: appTitle ?? null,
      type: 'coreApp',
      url: isWorkbenchApp ? serverUrl : await getDashboardAppURL({organizationId, serverUrl}),
    }

    // Federated apps surface through the workbench, which announces the URL;
    // only the package-unavailable fallback announces from here.
    if (isWorkbenchApp && !quiet) {
      output.log(`App dev server started at ${styleText(['blue', 'underline'], summary.url)}`)
    } else if (!isWorkbenchApp) {
      output.log(`Dev server started on port ${server.config.server.port}`)
      output.log(`View your app in the Sanity dashboard here:`)
      output.log(styleText(['blue', 'underline'], summary.url))
    }

    const upgrade = await upgradeNotice

    if (upgrade) {
      output.log(upgrade.text)
      summary.notices.push(upgrade.notice)
    }

    return {close, server, started: true, summary}
  } catch (err) {
    devDebug('Error starting app dev server', err)
    throw gracefulServerDeath('dev', config.httpHost, config.httpPort, err)
  }
}
