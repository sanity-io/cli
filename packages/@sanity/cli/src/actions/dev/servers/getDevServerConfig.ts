import {Console} from 'node:console'
import path from 'node:path'

import {type CliConfig, getSanityEnvVar, type Output} from '@sanity/cli-core'
import {logSymbols, spinner} from '@sanity/cli-core/ux'
import {isWorkbenchApp} from '@sanity/workbench-cli'
import {resolveAppEntry, resolveWorkbenchConfig} from '@sanity/workbench-cli/build'

import {type DevServerOptions} from '../../../server/devServer.js'
import {type CheckoutStack} from '../../../util/checkoutBlueprint.js'
import {determineIsApp} from '../../../util/determineIsApp.js'
import {getSharedServerConfig} from '../../../util/getSharedServerConfig.js'
import {resolveReactStrictMode} from '../../../util/resolveReactStrictMode.js'
import {type BlueprintMode} from '../../targets/blueprintMode.js'
import {type DevFlags} from '../types.js'

export function getDevServerConfig({
  blueprintDirectory,
  blueprintMode = 'classic',
  cliConfig,
  flags,
  httpPort,
  onStackResolved,
  output,
  workDir,
}: {
  blueprintDirectory?: string
  blueprintMode?: BlueprintMode
  cliConfig?: CliConfig
  flags: DevFlags
  httpPort?: number
  onStackResolved?: (stack: CheckoutStack) => void
  output: Output
  workDir: string
}): Omit<DevServerOptions, 'spinner'> {
  const configSpinner = spinner('Checking configuration files...')

  const baseConfig = getSharedServerConfig({
    cliConfig,
    flags: {
      host: flags.host,
      port: flags.port,
    },
    workDir,
  })

  configSpinner.succeed()

  const isApp = cliConfig ? determineIsApp(cliConfig) : false
  const reactStrictMode = resolveReactStrictMode(cliConfig)
  // `views`/`webWorkers` are declared via `defineApplication`, so read them off
  // the branded app result rather than the legacy `app` config type. A config is
  // not an app — it resolves separately and expands into its config module.
  const app = cliConfig?.app
  const workbenchConfig = resolveWorkbenchConfig(cliConfig)

  const envBasePath = getSanityEnvVar('BASEPATH', isApp ?? false)
  if (envBasePath && cliConfig?.project?.basePath) {
    output.warn(
      `Overriding configured base path (${cliConfig.project.basePath}) with value from environment variable (${envBasePath})`,
    )
  }

  // Unstable opt-in to Vite's experimental bundled dev mode, via
  // `unstable_bundledDev` in sanity.cli.ts. Defaults to off.
  const bundledDev = cliConfig?.unstable_bundledDev ?? false
  if (bundledDev) {
    output.log(`${logSymbols.info} Running dev server with experimental Vite bundled dev mode`)
  }

  return {
    ...baseConfig,
    blueprintDirectory,
    bundledDev,
    documentComponent: cliConfig?.unstable_documentComponent,
    // The app's navigable entry. A branded app that omits `entry` has no app
    // view: the runtime/federation skip the `./App` render path entirely.
    entry: resolveAppEntry(app),
    exposes: isWorkbenchApp(app)
      ? {views: app.views, webWorkers: app.webWorkers}
      : workbenchConfig
        ? {config: workbenchConfig}
        : undefined,
    // `devAction` passes an explicit port when a running workbench claimed the
    // configured one; otherwise the shared resolution stands.
    httpPort: httpPort ?? baseConfig.httpPort,
    isWorkbenchApp: isWorkbenchApp(app) || !!workbenchConfig,
    logger: flags.json ? new Console(process.stderr) : undefined,
    onStackResolved,
    reactCompiler: cliConfig && 'reactCompiler' in cliConfig ? cliConfig.reactCompiler : undefined,
    reactStrictMode,
    resourceBindings: blueprintMode === 'blueprints',
    staticPath: path.join(workDir, 'static'),
    typegen: cliConfig?.typegen,
    workbenchAppId: isWorkbenchApp(app) ? app.slug : undefined,
  }
}
