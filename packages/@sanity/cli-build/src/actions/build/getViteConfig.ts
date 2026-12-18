import path from 'node:path'

import babel from '@rolldown/plugin-babel'
import {findProjectRoot} from '@sanity/cli-core/config'
import {getCliTelemetry} from '@sanity/cli-core/telemetry'
import {type CliConfig, type ReactCompilerConfig, type UserViteConfig} from '@sanity/cli-core/types'
import {isStaging} from '@sanity/cli-core/util'
import {
  resourceBindingsChunkFileName,
  resourceBindingsCodeSplittingGroup,
  type WorkbenchExposes,
  workbenchOptimizeDeps,
  workbenchVitePlugins,
} from '@sanity/workbench-cli/build'
import viteReact, {reactCompilerPreset} from '@vitejs/plugin-react'
import {Features} from 'lightningcss'
import {
  type ConfigEnv,
  type InlineConfig,
  mergeConfig,
  type Plugin,
  type PluginOption,
  type Rolldown,
} from 'vite'

import {SANITY_CACHE_DIR} from '../../constants.js'
import {sanitySchemaExtractionPlugin} from '../schema/vite/plugin-schema-extraction.js'
import {type AutoUpdatesBuildConfig} from './autoUpdates.js'
import {getStudioBrowserTarget} from './browserTargets.js'
import {buildDebug} from './buildDebug.js'
import {type ExportUsageCollector} from './exportUsage/createExportUsageCollector.js'
import {normalizeBasePath} from './normalizeBasePath.js'
import {sanityBuildEntries} from './vite/plugin-sanity-build-entries.js'
import {sanityExportUsagePlugin} from './vite/plugin-sanity-export-usage.js'
import {sanityFaviconsPlugin} from './vite/plugin-sanity-favicons.js'
import {sanityRuntimeRewritePlugin} from './vite/plugin-sanity-runtime-rewrite.js'
import {sanityVendorChunks} from './vite/plugin-sanity-vendor-chunks.js'
import {getDefaultFaviconsPath} from './writeFavicons.js'

interface ViteOptions {
  /**
   * Root path of the studio/sanity app
   */
  cwd: string

  entries: {
    relativeConfigLocation: string | null
    // `null` when a branded app declares no `entry` (sanity-io/workbench spec 002-workbench-extension-api, US5) — no app view.
    relativeEntry: string | null
  }

  /**
   * Returns the environment variables to be injected into the config.
   */
  getEnvironmentVariables(): Record<string, string>

  /**
   * Mode to run vite in - eg development or production
   */
  mode: 'development' | 'production'

  reactCompiler: CliConfig['reactCompiler']

  /**
   * Additional plugins when configured, eg. typegen
   */
  additionalPlugins?: Plugin[]

  /**
   * API origin to add `preconnect` hints for in the emitted `index.html`
   * (production builds only).
   */
  apiPreconnectOrigin?: string

  /**
   * Auto-updates configuration (production builds only). When set, vendor
   * packages are emitted as hashed ESM chunks by this build and the import map
   * in `index.html` is derived from the build output.
   */
  autoUpdates?: AutoUpdatesBuildConfig

  /**
   * Base path (eg under where to serve the app - `/studio` or similar)
   * Will be normalized to ensure it starts and ends with a `/`
   */
  basePath?: string

  /**
   * Whether the emitted `index.html` renders a custom `_document.js`/`_document.tsx`
   * component from the project root. Defaults to `true`.
   */
  documentComponent?: boolean

  /**
   * Collects the sanity internals and deprecated exports the build imports (production builds only)
   */
  exportUsage?: ExportUsageCollector

  exposes?: WorkbenchExposes

  isApp?: boolean

  /**
   * Blueprints build (invoked via `@sanity/runtime-cli`). When set, the
   * resource-bindings module is forced into its own unhashed chunk at the bundle
   * root; otherwise no such chunk is produced.
   */
  isBlueprints?: boolean

  /**
   * Whether this is a workbench app (opted in via `defineApplication`). Drives
   * the module-federation build.
   */
  isWorkbenchApp?: boolean

  logger?: Console

  /**
   * Whether or not to minify the output (only used in `mode: 'production'`)
   */
  minify?: boolean

  /**
   * Output directory (eg where to place the built files, if any)
   */
  outputDir?: string

  /**
   * Schema extraction configuration
   */
  schemaExtraction?: CliConfig['schemaExtraction']

  /**
   * HTTP development server configuration
   */
  server?: {host?: string; port?: number}

  /**
   * Whether or not to enable source maps
   */
  sourceMap?: boolean

  /**
   * The workbench app's bus identity, stamped into its modules as
   * `__SANITY_APP_ID__` for `@sanity/runtime`. Only read for workbench apps.
   */
  workbenchAppId?: string
}

/**
 * Get a configuration object for Vite based on the passed options
 *
 * @internal Only meant for consumption inside of Sanity modules, do not depend on this externally
 */
export async function getViteConfig(options: ViteOptions): Promise<InlineConfig> {
  const {
    additionalPlugins,
    apiPreconnectOrigin,
    autoUpdates,
    basePath: rawBasePath = '/',
    cwd,
    documentComponent,
    entries,
    exportUsage,
    exposes,
    isApp,
    isBlueprints,
    isWorkbenchApp,
    logger,
    minify,
    mode,
    outputDir,
    reactCompiler,
    schemaExtraction,
    server,
    // default to `true` when `mode=development`
    sourceMap = options.mode === 'development',
    workbenchAppId,
  } = options

  const basePath = normalizeBasePath(rawBasePath)

  const customFaviconsPath = path.join(cwd, 'static')
  const defaultFaviconsPath = await getDefaultFaviconsPath()
  const staticPath = `${basePath}static`

  const envVars = options.getEnvironmentVariables()

  // Apps get `sanity` as a dev dependency for the CLI, so its browsers only bind studios
  const browserTarget = isApp ? undefined : await getStudioBrowserTarget(cwd)

  const sharedPlugins: PluginOption = [
    ...(exportUsage ? [sanityExportUsagePlugin(exportUsage)] : []),
    ...(browserTarget
      ? [
          {
            // Runs after the `vite` option and other plugins, so a target they set wins.
            // `cssTarget` follows `target` unless set
            config: {
              handler: ({build}) =>
                build?.target === undefined ? {build: {target: browserTarget}} : null,
              order: 'post',
            },
            name: 'sanity/browser-targets',
          } satisfies Plugin,
        ]
      : []),
    ...getReactPlugins(reactCompiler),
    ...(schemaExtraction?.enabled
      ? [
          sanitySchemaExtractionPlugin({
            additionalPatterns: schemaExtraction.watchPatterns,
            configPath: (await findProjectRoot(cwd)).path,
            enforceRequiredFields: schemaExtraction.enforceRequiredFields,
            output: logger,
            outputPath: schemaExtraction.path,
            telemetryLogger: getCliTelemetry(),
            workDir: cwd,
            workspaceName: schemaExtraction.workspace,
          }),
        ]
      : []),
  ]

  const viteConfig: InlineConfig = {
    base: basePath,
    build: {
      outDir: outputDir || path.resolve(cwd, 'dist'),
      sourcemap: sourceMap,
    },
    // Define a custom cache directory so that sanity's vite cache
    // does not conflict with any potential local vite projects
    cacheDir: `${SANITY_CACHE_DIR}/vite`,
    configFile: false,
    // Leave native `light-dark()` alone. Lightning CSS's polyfill
    // (`--lightningcss-light`/`--lightningcss-dark` + prefers-color-scheme)
    // ignores Studio theme / `color-scheme`. See lightningcss#873.
    css: {
      lightningcss: {
        exclude: Features.LightDark,
      },
    },
    define: {
      __SANITY_BUILD_TIMESTAMP__: JSON.stringify(Date.now()),
      __SANITY_STAGING__: isStaging(),
      'process.env.MODE': JSON.stringify(mode),
      'process.env.PKG_BUILD_VERSION': JSON.stringify(process.env.PKG_BUILD_VERSION),
      /**
       * Yes, double negatives are confusing.
       * The default value of `SC_DISABLE_SPEEDY` is `process.env.NODE_ENV === 'production'`: https://github.com/styled-components/styled-components/blob/99c02f52d69e8e509c0bf012cadee7f8e819a6dd/packages/styled-components/src/constants.ts#L34
       * Which means that in production, use the much faster way of inserting CSS rules, based on the CSSStyleSheet API (https://developer.mozilla.org/en-US/docs/Web/API/CSSStyleSheet/insertRule)
       * while in dev mode, use the slower way of inserting CSS rules, which appends text nodes to the `<style>` tag: https://github.com/styled-components/styled-components/blob/99c02f52d69e8e509c0bf012cadee7f8e819a6dd/packages/styled-components/src/sheet/Tag.ts#L74-L76
       * There are historical reasons for this, primarily that browsers initially did not support editing CSS rules in the DevTools inspector if `CSSStyleSheet.insetRule` were used.
       * However, that's no longer the case (since Chrome 81 back in April 2020: https://developer.chrome.com/docs/css-ui/css-in-js), the latest version of FireFox also supports it,
       * and there is no longer any reason to use the much slower method in dev mode.
       */
      'process.env.SC_DISABLE_SPEEDY': JSON.stringify('false'),
      ...envVars,
    },
    envPrefix: isApp ? 'SANITY_APP_' : 'SANITY_STUDIO_',
    logLevel: mode === 'production' ? 'silent' : 'info',
    mode,
    plugins: [
      // Federation builds skip the serve-only client plugins (favicons, runtime
      // rewrite) — they no-op at build. `sanityBuildEntries` is scoped to the
      // `client` environment so it emits the standalone SPA `index.html`
      // (bridge-free) when the workbench remote SPA is enabled, and no-ops in the
      // federation env / when no client env exists (see plugin-sanity-environment).
      ...(isWorkbenchApp
        ? [
            ...sharedPlugins,
            await workbenchVitePlugins({
              appId: workbenchAppId,
              autoUpdates,
              cwd,
              entries,
              exposes,
              isApp,
              isBlueprints,
            }),
            {
              ...sanityBuildEntries({
                apiPreconnectOrigin,
                autoUpdates,
                basePath,
                bridge: false,
                cwd,
                documentComponent,
                isApp,
              }),
              applyToEnvironment: (env) => env.name === 'client',
            } satisfies Plugin,
            ...(autoUpdates ? [sanityVendorChunks(autoUpdates)] : []),
          ]
        : [
            ...sharedPlugins,
            sanityFaviconsPlugin({
              customFaviconsPath,
              defaultFaviconsPath,
              staticUrlPath: staticPath,
            }),
            sanityRuntimeRewritePlugin(),
            sanityBuildEntries({
              apiPreconnectOrigin,
              autoUpdates,
              basePath,
              cwd,
              documentComponent,
              isApp,
            }),
          ]),
      // Caller-provided plugins (e.g. typegen in dev) aren't client-specific,
      // so they apply to federation builds too.
      ...(additionalPlugins || []),
    ],
    resolve: {
      dedupe: ['react', 'react-dom', 'sanity', 'styled-components'],
      // Honor the studio's tsconfig `paths`, consistent with studioWorkerLoader.worker.ts.
      tsconfigPaths: true,
    },
    root: cwd,
    server: {
      host: server?.host,
      port: server?.port || 3333,
      // Apps drift to a free port (the reported URL embeds whichever port was
      // claimed), and workbench runs stack servers on adjacent ports — both
      // need the fallback. Studios fail fast on a busy port.
      strictPort: !isApp && !isWorkbenchApp,

      /**
       * Significantly speed up startup time,
       * and most importantly eliminates the `new dependencies optimized: foobar. optimized dependencies changed. reloading`
       * types of initial reload loops that otherwise happen as vite discovers deps that need to be optimized.
       * This option starts the traversal up front, and warms up the dep tree required to render the userland sanity.config.ts file,
       * and thus avoids frustrating reload loops.
       */
      warmup: {
        clientFiles: ['./.sanity/runtime/app.js'],
      },
    },
  }

  // Front-load the deps the federation `exposes` reach only via the host's
  // dynamic imports, which Vite's dep scanner (crawling from the HTML entry)
  // otherwise misses — see `workbenchOptimizeDeps`. Dev-server only; Vite
  // ignores `optimizeDeps` at build. Set before the userland `vite` hook so an
  // app can still extend the list.
  if (isWorkbenchApp && mode === 'development') {
    const runtimeDir = path.join(cwd, '.sanity', 'runtime')
    const appSources = [entries.relativeEntry, entries.relativeConfigLocation]
      .filter((relativePath): relativePath is string => relativePath !== null)
      .map((relativePath) => path.resolve(runtimeDir, relativePath))
    viteConfig.optimizeDeps = workbenchOptimizeDeps({appSources, cwd, exposes})
  }

  // Federation builds don't produce a client bundle — the federation
  // plugin configures its own environment and build entry point.
  if (mode === 'production' && !isWorkbenchApp) {
    if (autoUpdates) {
      viteConfig.plugins!.push(sanityVendorChunks(autoUpdates))
    }

    viteConfig.build = {
      ...viteConfig.build,

      assetsDir: 'static',
      emptyOutDir: false, // Rely on CLI to do this
      minify: minify ? 'oxc' : false,

      rolldownOptions: {
        input: {
          sanity: path.join(cwd, '.sanity', 'runtime', 'app.js'),
        },
        onwarn: onRolldownWarn,
        ...(isBlueprints
          ? {
              output: {
                // Blueprints only: keep the resource-bindings module in its
                // own unhashed chunk at the bundle root so Brett can rewrite
                // it at deploy. The chunk sizing lives on the group itself
                // (see `resourceBindingsCodeSplittingGroup`), so it only
                // affects the bindings module and not automatic chunking.
                chunkFileNames: (chunk) =>
                  resourceBindingsChunkFileName(chunk.name) ?? 'static/[name]-[hash].js',
                codeSplitting: {
                  groups: [resourceBindingsCodeSplittingGroup],
                },
              },
            }
          : {}),
      },
    }
  }

  return viteConfig
}

/**
 * The React plugin(s) for the given `reactCompiler` configuration.
 *
 * With the (default) babel transform the compiler runs as a babel preset
 * next to a plain `viteReact()`. With the experimental oxc transform,
 * `viteReact`'s `compiler` option lets `oxc-transform-react` own the React
 * Compiler, TypeScript/JSX and Fast Refresh transforms in one pass. The
 * `transform` discriminator is stripped so neither compiler receives an
 * option it does not know.
 */
function getReactPlugins(reactCompiler: CliConfig['reactCompiler']): PluginOption[] {
  const config: ReactCompilerConfig | undefined =
    reactCompiler === true ? {} : reactCompiler || undefined

  if (!config) {
    return [viteReact()]
  }

  if (config.transform === 'oxc') {
    const {transform, ...compilerOptions} = config
    return [viteReact({compiler: compilerOptions})]
  }

  const {transform, ...compilerOptions} = config
  return [viteReact(), babel({presets: [reactCompilerPreset(compilerOptions)]})]
}

function onRolldownWarn(warning: Rolldown.RolldownLog, warn: Rolldown.LoggingFunction) {
  if (suppressUnusedImport(warning)) {
    return
  }

  warn(warning)
}

function suppressUnusedImport(warning: Rolldown.RolldownLog & {ids?: string[]}): boolean {
  if (warning.code !== 'UNUSED_EXTERNAL_IMPORT') return false

  // Suppress:
  // ```
  // "useDebugValue" is imported from external module "react"…
  // ```
  if (warning.names?.includes('useDebugValue')) {
    warning.names = warning.names.filter((n) => n !== 'useDebugValue')
    if (warning.names.length === 0) return true
  }

  // If some library does something unexpected, we suppress since it isn't actionable
  if (warning.ids?.every((id) => id.includes('/node_modules/') || id.includes('\\node_modules\\')))
    return true

  return false
}

/**
 * Re-asserts the critical parts of the default config after a userland vite
 * config (`vite` in `sanity.cli.ts`) has been applied.
 *
 * Everything `getViteConfig` sets under `build.rolldownOptions` is load-bearing:
 * the `input` entries (the studio entry plus, for auto-updating studios/apps,
 * the vendor entries), `preserveEntrySignatures`, the `experimental` flags the
 * vendor plugins rely on, and the `output` chunk naming. A userland config that
 * returns a brand-new object for any of these would silently break the build
 * (e.g. vendor chunks never emitted while the bundle still treats them as
 * external), so the default `rolldownOptions` are deep-merged back over the
 * userland config: userland additions survive, replacements of critical
 * options are healed.
 *
 * @param config - User-modified configuration
 * @param defaultConfig - The configuration produced by `getViteConfig`, before the userland config was applied
 * @returns Merged configuration
 * @internal
 */
export async function finalizeViteConfig(
  config: InlineConfig,
  defaultConfig: InlineConfig,
): Promise<InlineConfig> {
  if (typeof config.build?.rolldownOptions?.input !== 'object') {
    throw new TypeError(
      'Vite config must contain `build.rolldownOptions.input`, and it must be an object',
    )
  }

  if (!config.root) {
    throw new Error(
      'Vite config must contain `root` property, and must point to the Sanity root directory',
    )
  }

  return mergeConfig(config, {
    build: {
      rolldownOptions: defaultConfig.build?.rolldownOptions ?? {},
    },
  })
}

/**
 * Merge user-provided Vite configuration object or function
 *
 * @param defaultConfig - Default configuration object
 * @param userConfig - User-provided configuration object or function
 * @returns Merged configuration
 * @internal
 */
export async function extendViteConfigWithUserConfig(
  env: ConfigEnv,
  defaultConfig: InlineConfig,
  userConfig: UserViteConfig,
): Promise<InlineConfig> {
  let config = defaultConfig

  if (typeof userConfig === 'function') {
    buildDebug('Extending vite config using user-specified function')
    config = await userConfig(config, env)
  } else if (typeof userConfig === 'object') {
    buildDebug('Merging vite config using user-specified object')
    config = mergeConfig(config, userConfig)
  }

  return config
}
