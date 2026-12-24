import path from 'node:path'

import {
  extendViteConfigWithUserConfig,
  getViteConfig,
  writeSanityRuntime,
} from '@sanity/cli-build/_internal/build'
import {
  getAppEnvironmentVariables,
  getStudioEnvironmentVariables,
} from '@sanity/cli-build/_internal/env'
import {CliConfig, getCliTelemetry, type UserViteConfig} from '@sanity/cli-core'
import {type WorkbenchExposes} from '@sanity/workbench-cli/build'
import {type FSWatcher} from 'chokidar'
import {createLogger, createServer, type InlineConfig, type ViteDevServer} from 'vite'

import {prepareResourceBindings} from './resourceBindings.js'
import {serverDebug} from './serverDebug.js'
import {sanityBundledDevLoadingScreenPlugin} from './vite/plugin-sanity-bundled-dev-loading-screen.js'
import {sanityTypegenPlugin} from './vite/plugin-typegen.js'

const debug = serverDebug.extend('dev')

export interface DevServerOptions {
  basePath: string
  cwd: string
  httpPort: number

  reactCompiler: CliConfig['reactCompiler']
  reactStrictMode: boolean | undefined

  staticPath: string

  appTitle?: string
  /** Enable Vite's experimental bundled dev mode (`experimental.bundledDev`). */
  bundledDev?: boolean
  /** Whether to load a custom `_document.js`/`_document.tsx` component. Defaults to `true`. */
  documentComponent?: boolean
  entry?: string
  exposes?: WorkbenchExposes
  httpHost?: string
  isApp?: boolean
  isWorkbenchApp?: boolean
  logger?: Console
  projectName?: string
  /** Resolve Blueprint resource bindings (Blueprints mode). Off in classic mode. */
  resourceBindings?: boolean
  schemaExtraction?: CliConfig['schemaExtraction']
  typegen?: CliConfig['typegen']
  vite?: UserViteConfig
  /** The workbench app's bus identity (`__SANITY_APP_ID__`). */
  workbenchAppId?: string
}

interface DevServer {
  close(): Promise<void>
  server: ViteDevServer
  url: string

  watcher?: FSWatcher
}

export async function startDevServer(options: DevServerOptions): Promise<DevServer> {
  const {
    appTitle,
    basePath,
    bundledDev,
    cwd,
    documentComponent,
    entry,
    exposes,
    httpHost,
    httpPort,
    isApp,
    isWorkbenchApp,
    logger,
    reactCompiler,
    reactStrictMode,
    resourceBindings,
    schemaExtraction,
    typegen,
    vite: extendViteConfig,
    workbenchAppId,
  } = options

  debug('Writing Sanity runtime files')
  // Awaited together, so a failure in either is handled and neither is left running unobserved
  const [{entries, watcher}, resourceBindingsPlugin] = await Promise.all([
    writeSanityRuntime({
      appTitle,
      basePath,
      cwd,
      documentComponent,
      entry,
      isApp,
      isWorkbenchApp,
      reactStrictMode,
      watch: true,
    }),
    resourceBindings ? prepareResourceBindings(cwd) : undefined,
  ])

  debug('Resolving vite config')
  const mode = 'development'

  function getEnvironmentVariables() {
    return isApp
      ? getAppEnvironmentVariables({jsonEncode: true, prefix: 'process.env.'})
      : getStudioEnvironmentVariables({jsonEncode: true, prefix: 'process.env.'})
  }

  let viteConfig: InlineConfig = await getViteConfig({
    additionalPlugins: [
      ...(resourceBindingsPlugin ? [resourceBindingsPlugin] : []),
      // Add typegen when enabled
      ...(typegen?.enabled
        ? [
            sanityTypegenPlugin({
              config: typegen,
              output: logger,
              telemetryLogger: getCliTelemetry(),
              workDir: cwd,
            }),
          ]
        : []),
      // Replace Vite's default "Bundling in progress" page in bundled dev mode
      ...(bundledDev ? [sanityBundledDevLoadingScreenPlugin({title: appTitle})] : []),
    ],
    basePath,
    cwd,
    entries,
    exposes,
    getEnvironmentVariables,
    isApp,
    isWorkbenchApp,
    logger,
    mode: 'development',
    reactCompiler,
    schemaExtraction,
    server: {host: httpHost, port: httpPort},
    workbenchAppId,
  })

  // Opt into Vite's experimental bundled dev mode. Set before the user-config
  // extension below so a `vite` override in sanity.cli.ts still has final say.
  //
  // Bundled mode bundles the app up front from an HTML entry, defaulting to
  // `<root>/index.html`. Sanity has no such file — it serves a virtual document
  // rewritten to `.sanity/runtime/index.html` — so point the bundler at the real
  // runtime HTML, otherwise the build fails with UNRESOLVED_ENTRY.
  //
  // Also force `strictExecutionOrder` so shared chunks cannot evaluate before the
  // entry chunk's react-refresh preamble (which otherwise throws
  // "@vitejs/plugin-react can't detect preamble").
  // See https://github.com/vitejs/vite-plugin-react/issues/1191
  if (bundledDev) {
    const existingRolldown = viteConfig.build?.rolldownOptions
    const existingOutput = existingRolldown?.output
    viteConfig = {
      ...viteConfig,
      build: {
        ...viteConfig.build,
        rolldownOptions: {
          ...existingRolldown,
          input: path.join(cwd, '.sanity', 'runtime', 'index.html'),
          output: Array.isArray(existingOutput)
            ? existingOutput.map((entry) => ({...entry, strictExecutionOrder: true}))
            : {...existingOutput, strictExecutionOrder: true},
        },
      },
      experimental: {...viteConfig.experimental, bundledDev: true},
    }
  }

  // Extend Vite configuration with user-provided config
  if (extendViteConfig) {
    viteConfig = await extendViteConfigWithUserConfig(
      {command: 'serve', mode},
      viteConfig,
      extendViteConfig,
    )
  }

  if (logger) {
    viteConfig = {
      ...viteConfig,
      customLogger: createLogger(viteConfig.logLevel, {allowClearScreen: false, console: logger}),
    }
  }

  debug('Creating vite server')
  const server = await createServer(viteConfig)

  debug('Listening on specified port')
  await server.listen()

  const {local, network} = server.resolvedUrls!

  return {
    close: async () => {
      if (watcher) {
        await watcher.close()
      }
      await server.close()
    },
    server,
    url: local[0] ?? network[0],
    watcher,
  }
}
