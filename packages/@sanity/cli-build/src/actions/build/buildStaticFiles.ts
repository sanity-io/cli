import path from 'node:path'

import {type CliConfig, type UserViteConfig} from '@sanity/cli-core/types'
import {buildFederatedApp, type WorkbenchExposes} from '@sanity/workbench-cli/build'
import {build, type Plugin} from 'vite'

import {copyDir} from '../../util/copyDir.js'
import {type AutoUpdatesBuildConfig} from './autoUpdates.js'
import {buildDebug} from './buildDebug.js'
import {type ExportUsageCollector} from './exportUsage/createExportUsageCollector.js'
import {
  getAppEnvironmentVariables,
  getStudioEnvironmentVariables,
} from './getEnvironmentVariables.js'
import {extendViteConfigWithUserConfig, finalizeViteConfig, getViteConfig} from './getViteConfig.js'
import {writeFavicons} from './writeFavicons.js'
import {resolveEntries, writeSanityRuntime} from './writeSanityRuntime.js'

export interface ChunkModule {
  name: string
  renderedLength: number
}

export interface ChunkStats {
  modules: ChunkModule[]
  name: string
}

interface StaticBuildOptions {
  basePath: string
  cwd: string
  outputDir: string

  /** Plugins the caller adds to the build, eg. the resource bindings plugin for `sanity build`. */
  additionalPlugins?: Plugin[]

  /** API origin to add `preconnect` hints for in the emitted `index.html`. */
  apiPreconnectOrigin?: string
  appTitle?: string
  autoUpdates?: AutoUpdatesBuildConfig
  /** Whether to load a custom `_document.js`/`_document.tsx` component. Defaults to `true`. */
  documentComponent?: boolean
  entry?: string
  /** Collects the sanity internals and deprecated exports the build imports. */
  exportUsage?: ExportUsageCollector
  exposes?: WorkbenchExposes
  isApp?: boolean
  /** Blueprints build (via `@sanity/runtime-cli`) — emit the resource-bindings module. */
  isBlueprints?: boolean
  /** Workbench app (opted in via `defineApplication`) — drives the federation build. */
  isWorkbenchApp?: boolean
  minify?: boolean
  profile?: boolean
  reactCompiler?: CliConfig['reactCompiler']
  schemaExtraction?: CliConfig['schemaExtraction']
  sourceMap?: boolean
  vite?: UserViteConfig
  /** The workbench app's bus identity (`__SANITY_APP_ID__`). */
  workbenchAppId?: string
}

/**
 * Builds static files
 *
 * @internal
 */
export async function buildStaticFiles(
  options: StaticBuildOptions,
): Promise<{chunks: ChunkStats[]}> {
  const {
    additionalPlugins,
    apiPreconnectOrigin,
    appTitle,
    autoUpdates,
    basePath,
    cwd,
    documentComponent,
    entry,
    exportUsage,
    exposes,
    isApp,
    isBlueprints,
    isWorkbenchApp,
    minify = true,
    outputDir,
    reactCompiler,
    schemaExtraction,
    sourceMap = false,
    vite: extendViteConfig,
    workbenchAppId,
  } = options

  const mode = 'production'

  /* Federation builds only produce the federation environment
   * (remote-entry, mf-manifest) — skip client-specific steps like
   * runtime generation, static file copies, and favicons.
   */
  if (isWorkbenchApp) {
    // Every federated app and studio also serves itself standalone: emit an SPA
    // (index.html + bootstrap + favicons) into the same `dist` as the federation
    // output via a dedicated `client` environment (see plugin-sanity-environment).
    // Skipped for a dock-only app (no `./App` to mount), matching `exposesApp` in
    // plugin.ts.
    const emitSpa = !(isApp && !entry)

    let entries: Awaited<ReturnType<typeof resolveEntries>>
    if (emitSpa) {
      buildDebug('Writing Sanity runtime files (standalone SPA)')
      ;({entries} = await writeSanityRuntime({
        appTitle,
        basePath,
        cwd,
        documentComponent,
        entry,
        isApp,
        isBlueprints,
        isWorkbenchApp,
        reactStrictMode: false,
        watch: false,
      }))
    } else {
      buildDebug('Resolving entries for federation build')
      entries = await resolveEntries({cwd, entry, isApp, isWorkbenchApp})
    }

    buildDebug('Resolving vite config (federation)')
    let viteConfig = await getViteConfig({
      additionalPlugins,
      apiPreconnectOrigin,
      autoUpdates,
      basePath,
      cwd,
      documentComponent,
      entries,
      exportUsage,
      exposes,
      getEnvironmentVariables,
      isApp,
      isBlueprints,
      isWorkbenchApp,
      minify,
      mode,
      outputDir,
      reactCompiler,
      // Schema extraction is a build-time artifact, not a client-specific step,
      // so a federated studio extracts its schema like the legacy studio build.
      schemaExtraction,
      sourceMap,
      workbenchAppId,
    })

    // Apply the user's Vite config so plugins like `@vanilla-extract/vite-plugin`
    // transform source files before the federation environment is bundled.
    // `finalizeViteConfig` is intentionally skipped: the federation environment
    // has its own entry and does not use `.sanity/runtime/app.js`.
    if (extendViteConfig) {
      viteConfig = await extendViteConfigWithUserConfig(
        {command: 'build', mode},
        viteConfig,
        extendViteConfig,
      )
    }

    if (emitSpa) {
      const fromPath = path.join(cwd, 'static')
      const staticPath = path.join(outputDir, 'static')
      buildDebug(`Copying static files from ${fromPath} to output dir`)
      await copyDir(fromPath, staticPath)
      buildDebug('Writing favicons to output dir')
      const faviconBasePath = `${basePath.replace(/\/+$/, '')}/static`
      await writeFavicons(faviconBasePath, staticPath)
    }

    buildDebug('Bundling federation environment')
    await buildFederatedApp(viteConfig, {
      // Custom Vite hooks and auto-update externals resolve different dependencies in the two environments.
      reuseStandaloneBuild: emitSpa && !extendViteConfig && !autoUpdates,
    })
    buildDebug('Bundling complete')
    // TODO: add stats here
    return {chunks: []}
  }

  buildDebug('Writing Sanity runtime files')
  const {entries} = await writeSanityRuntime({
    appTitle,
    basePath,
    cwd,
    documentComponent,
    entry,
    isApp,
    isBlueprints,
    isWorkbenchApp,
    reactStrictMode: false,
    watch: false,
  })

  function getEnvironmentVariables() {
    return isApp
      ? getAppEnvironmentVariables({jsonEncode: true, prefix: 'process.env.'})
      : getStudioEnvironmentVariables({jsonEncode: true, prefix: 'process.env.'})
  }

  buildDebug('Resolving vite config')
  let viteConfig = await getViteConfig({
    additionalPlugins,
    apiPreconnectOrigin,
    autoUpdates,
    basePath,
    cwd,
    documentComponent,
    entries,
    exportUsage,
    getEnvironmentVariables,
    isApp,
    isBlueprints,
    isWorkbenchApp,
    minify,
    mode,
    outputDir,
    reactCompiler,
    schemaExtraction,
    sourceMap,
  })

  if (extendViteConfig) {
    const defaultViteConfig = viteConfig
    viteConfig = await extendViteConfigWithUserConfig(
      {command: 'build', mode},
      viteConfig,
      extendViteConfig,
    )
    viteConfig = await finalizeViteConfig(viteConfig, defaultViteConfig)
  }

  const fromPath = path.join(cwd, 'static')
  // Copy files placed in /static to the built /static
  buildDebug(`Copying static files from ${fromPath} to output dir`)
  const staticPath = path.join(outputDir, 'static')
  await copyDir(fromPath, staticPath)

  // Write favicons, not overwriting ones that already exist, to static folder
  buildDebug('Writing favicons to output dir')
  const faviconBasePath = `${basePath.replace(/\/+$/, '')}/static`
  await writeFavicons(faviconBasePath, staticPath)

  buildDebug('Bundling using vite')
  const bundle = await build(viteConfig)
  buildDebug('Bundling complete')

  // For typescript only - this shouldn't ever be the case given we're not watching
  if (Array.isArray(bundle) || !('output' in bundle)) {
    return {chunks: []}
  }

  const stats: ChunkStats[] = []
  for (const chunk of bundle.output) {
    if (chunk.type !== 'chunk') {
      continue
    }

    stats.push({
      modules: Object.entries(chunk.modules).map(([rawFilePath, chunkModule]) => {
        const filePath = rawFilePath.startsWith('\u0000')
          ? rawFilePath.slice('\u0000'.length)
          : rawFilePath

        return {
          name: path.isAbsolute(filePath) ? path.relative(cwd, filePath) : filePath,
          renderedLength: chunkModule.renderedLength,
        }
      }),
      name: chunk.name,
    })
  }

  return {chunks: stats}
}
