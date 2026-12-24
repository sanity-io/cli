import {styleText} from 'node:util'

import {
  checkRequiredDependencies,
  checkStudioDependencyVersions,
  compareDependencyVersions,
  getUnavailableVersionsWarning,
} from '@sanity/cli-build/_internal/build'
import {
  getStudioEnvironmentVariables,
  warnAboutLegacyEnvironmentVariables,
} from '@sanity/cli-build/_internal/env'
import {exitCodes, getLocalPackageVersion, isInteractive} from '@sanity/cli-core'
import {confirm, logSymbols, spinner} from '@sanity/cli-core/ux'
import {isWorkbenchApp} from '@sanity/workbench-cli'
import {type DevSummary} from '@sanity/workbench-cli/dev'
import {parse as semverParse} from 'semver'

import {startDevServer} from '../../../server/devServer.js'
import {gracefulServerDeath} from '../../../server/gracefulServerDeath.js'
import {getProjectById} from '../../../services/projects.js'
import {getAppId} from '../../../util/appId.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {upgradePackages} from '../../../util/packageManager/upgradePackages.js'
import {hasLocalUnclaimedProject} from '../../../util/unclaimedProjects.js'
import {checkDependenciesEventListenerFactory} from '../../build/eventListenerFactory.js'
import {shouldAutoUpdate} from '../../build/shouldAutoUpdate.js'
import {devDebug} from '../devDebug.js'
import {type DevActionOptions, type StartDevServerResult} from '../types.js'
import {getDashboardAppURL} from './getDashboardAppUrl.js'
import {getDevServerConfig} from './getDevServerConfig.js'

export async function startStudioDevServer(
  options: DevActionOptions,
): Promise<StartDevServerResult> {
  const {cliConfig, flags, httpPort, isRestarting, output, quiet = false, workDir} = options
  const projectId = cliConfig?.api?.projectId
  let organizationId: string | undefined

  // Workbench apps don't load through the dashboard, so the flag has no
  // meaning for them and is ignored.
  const loadInDashboard = flags['load-in-dashboard'] && !isWorkbenchApp(cliConfig?.app)

  if (!isRestarting) await checkStudioDependencyVersions(workDir, output)

  const {installedSanityVersion} = await checkRequiredDependencies({
    ...options,
    ...checkDependenciesEventListenerFactory(output),
  })

  if (!isRestarting && shouldAutoUpdate({cliConfig, flags, output})) {
    // Get the clean version without build metadata: https://semver.org/#spec-item-10
    const cleanSanityVersion = semverParse(installedSanityVersion)?.version
    if (!cleanSanityVersion) {
      throw new Error(`Failed to parse installed Sanity version: ${installedSanityVersion}`)
    }

    const sanityDependencies = [
      {name: 'sanity', version: cleanSanityVersion},
      {name: '@sanity/vision', version: cleanSanityVersion},
    ]

    output.log(`${logSymbols.info} Running with auto-updates enabled`)

    // Check local versions against deployed versions
    let result: Awaited<ReturnType<typeof compareDependencyVersions>> | undefined

    const appId = getAppId(cliConfig)

    try {
      result = await compareDependencyVersions(sanityDependencies, workDir, {appId})
    } catch (err) {
      output.warn(`Failed to compare local versions against auto-updating versions: ${err}`)
    }

    if (result?.unavailable?.length) {
      output.warn(getUnavailableVersionsWarning(result.unavailable))
    }

    if (result?.unresolvedPrerelease.length) {
      for (const mod of result.unresolvedPrerelease) {
        output.warn(
          `Your local version of ${mod.pkg} (${mod.version}) is a prerelease not available on the auto-updates CDN. The locally installed version will be used.`,
        )
      }
    }

    // mismatch between local and auto-updating dependencies
    if (result?.mismatched.length) {
      const message =
        `The following local package versions are different from the versions currently served at runtime.\n` +
        `When using auto updates, we recommend that you run with the same versions locally as will be used when deploying.\n\n` +
        `${result.mismatched.map((mod) => ` - ${mod.pkg} (local version: ${mod.installed}, runtime version: ${mod.remote})`).join('\n')}\n\n`

      if (isInteractive() && !flags.json) {
        const shouldUpgrade = await confirm({
          default: true,
          message: styleText('yellow', `${message}Do you want to upgrade local versions?`),
        })
        if (shouldUpgrade) {
          await upgradePackages(
            {
              packageManager: (await getPackageManagerChoice(workDir, {interactive: false})).chosen,
              packages: result.mismatched.map((res) => [res.pkg, res.remote]),
            },
            {output, workDir},
          )
        }
      } else {
        // In this case we warn the user but we don't ask them if they want to upgrade because it's not interactive.
        output.log(styleText('yellow', message))
      }
    }
  }

  if (!isRestarting && cliConfig?.schemaExtraction?.enabled) {
    output.log(`${logSymbols.info} Running dev server with schema extraction enabled`)
  }

  const config = getDevServerConfig({
    blueprintMode: options.blueprintMode,
    cliConfig,
    flags,
    httpPort,
    output,
    workDir,
  })

  if (loadInDashboard) {
    if (!projectId) {
      output.error('Project Id is required to load in dashboard', {exit: exitCodes.RUNTIME_ERROR})
    }

    try {
      const project = await getProjectById(projectId!)
      organizationId = project.organizationId!
    } catch (error) {
      devDebug('Error getting organization id from project id', error)
      output.error('Failed to get organization id from project id', {exit: exitCodes.RUNTIME_ERROR})
    }
  }

  warnAboutLegacyEnvironmentVariables(output, getStudioEnvironmentVariables(), 'studio')

  try {
    const startTime = Date.now()
    const spin = spinner({isSilent: quiet, text: 'Starting dev server'}).start()
    const {close, server, url} = await startDevServer(config)
    spin.succeed()

    const {port} = server.config.server
    const serverUrl = new URL(url).origin
    const summary: DevSummary = {
      durationMs: Date.now() - startTime,
      notices: [],
      organizationId: organizationId ?? null,
      serverUrl,
      title: null,
      type: 'studio',
      url: loadInDashboard
        ? await getDashboardAppURL({organizationId: organizationId!, serverUrl})
        : url,
      viteVersion: await getLocalPackageVersion('vite', import.meta.url),
    }

    if (loadInDashboard) {
      output.log(`Dev server started on port ${port}`)
      output.log(`View your studio in the Sanity dashboard here:`)
      output.log(styleText(['blue', 'underline'], summary.url))
    } else if (!quiet) {
      output.log(
        `Sanity Studio ` +
          `using ${styleText('cyan', `vite@${summary.viteVersion}`)} ` +
          `ready in ${styleText('cyan', `${summary.durationMs}ms`)} ` +
          `and running at ${styleText('cyan', url)}`,
      )
      if (
        !flags.json &&
        process.env.SANITY_AUTH_TOKEN &&
        projectId &&
        hasLocalUnclaimedProject(projectId)
      ) {
        output.log(
          `To sign in before claiming, use this URL template: ${styleText('cyan', `${url}#token=$token`)}`,
        )
        output.log(
          `Get the token from SANITY_AUTH_TOKEN in .env.local (or run \`sanity projects unclaimed --project ${projectId}\`).`,
        )
        output.log('URL-encode the token and replace $token in the template.')
      }
    }

    return {close, server, started: true, summary}
  } catch (err) {
    devDebug('Error starting studio dev server', err)
    throw gracefulServerDeath('dev', config.httpHost, config.httpPort, err)
  }
}
