import {mkdir, rm, writeFile} from 'node:fs/promises'
import path from 'node:path'

import {getLocalPackageVersion} from '@sanity/cli-core/package-manager'
import {getCliTelemetry} from '@sanity/cli-core/telemetry'
import {type CliConfig, type Output, type UserViteConfig} from '@sanity/cli-core/types'
import {isInteractive, isTrueish} from '@sanity/cli-core/util'
import {getTimer, logSymbols} from '@sanity/cli-core/ux'
import {readBuiltManifest, type WorkbenchExposes} from '@sanity/workbench-cli/build'
import {parse as semverParse} from 'semver'
import {type Plugin} from 'vite'

import {StudioBuildTrace, StudioExportUsageTrace} from '../../telemetry/build.telemetry.js'
import {
  CompareDependencyVersions,
  CompareDependencyVersionsResult,
  getUnavailableVersionsWarning,
} from '../../util/compareDependencyVersions.js'
import {formatModuleSizes, sortModulesBySize} from '../../util/moduleFormatUtils.js'
import {buildDebug} from './buildDebug.js'
import {buildStaticFiles} from './buildStaticFiles.js'
import {checkRequiredDependencies} from './checkRequiredDependencies.js'
import {checkStudioDependencyVersions} from './checkStudioDependencyVersions.js'
import {type BuildEventListener, type MessageFunc} from './eventListener.js'
import {createExportUsageCollector} from './exportUsage/createExportUsageCollector.js'
import {readDeprecatedExports} from './exportUsage/readDeprecatedExports.js'
import {type ExportUsage} from './exportUsage/types.js'
import {getApiPreconnectOrigin} from './getApiPreconnectOrigin.js'
import {getAutoUpdatesCssUrls, getAutoUpdatesImportMap} from './getAutoUpdatesImportMap.js'
import {getStudioEnvironmentVariables} from './getEnvironmentVariables.js'
import {handlePrereleaseVersions} from './handlePrereleaseVersions.js'
import {logPublicEnvironmentVariables} from './logPublicEnvironmentVariables.js'
import {resolveVendorBuildConfig} from './resolveVendorBuildConfig.js'
import {
  warnAboutSecretEnvironmentVariables,
  warnAboutSecretsInBuildOutput,
} from './secretScan/scanForSecrets.js'

/** Written to the `static` folder of the build output. */
export const EXPORT_USAGE_FILE_NAME = 'sanity-export-usage.json'

export interface BuildStudioEventListener extends BuildEventListener {
  onBuildEnd: MessageFunc
  onBuildFail: MessageFunc
  onBuildStart: MessageFunc
  onCleanOutputDirEnd: MessageFunc
  onCleanOutputDirStart: MessageFunc
  onIncompatibleDeclaredStyledComponentsVersionRange: MessageFunc
  onIncompatibleInstalledStyledComponentsVersionRange: MessageFunc
  onInteractiveNonDefaultOutputDir({message}: {message: string}): Promise<{shouldClean: boolean}>
  onInvalidStyledComponentsVersionRange: MessageFunc
  onNoDeclaredStyledComponentsVersion: MessageFunc
  onNoInstalledSanityVersion: MessageFunc
  onNoInstalledStyledComponentsVersion: MessageFunc
  onVersionMismatchInInteractiveAutoUpdate(params: {
    mismatched: CompareDependencyVersions[]
    versionMismatchWarning: string
  }): Promise<{stopBuild: boolean}>
  onVersionMismatchInNonInteractiveAutoUpdate(params: {versionMismatchWarning: string}): void
}

export interface BuildOptions {
  appId: string | undefined
  autoUpdatesEnabled: boolean
  checkAppId: () => void
  compareDependencyVersions: (
    packages: {name: string; version: string}[],
  ) => Promise<CompareDependencyVersionsResult>
  determineBasePath: () => string
  eventListener: Partial<BuildStudioEventListener>
  isApp: boolean
  isWorkbenchApp: boolean
  minify: boolean
  outDir: string | undefined
  output: Output
  reactCompiler: boolean | CliConfig['reactCompiler'] | undefined
  schemaExtraction: CliConfig['schemaExtraction']
  secretScan: CliConfig['secretScan']
  sourceMap: boolean
  stats: boolean
  unattendedMode: boolean
  vite: UserViteConfig | undefined
  workDir: string

  /** Plugins the caller adds to the build, eg. the resource bindings plugin for `sanity build`. */
  additionalPlugins?: Plugin[]
  /**
   * The `api` section of the CLI config. Its project ID (and `apiHost`, when set)
   * determine the API origin hinted with `preconnect` in the emitted `index.html`.
   */
  api?: {apiHost?: unknown; projectId?: unknown}
  /** The build runs as part of `sanity deploy`. Reported with the export usage. */
  calledFromDeploy?: boolean
  /** Whether to load a custom `_document.js`/`_document.tsx` component. Defaults to `true`. */
  documentComponent?: boolean
  exposes?: WorkbenchExposes
  /**
   * The build is running under Sanity Blueprints (invoked programmatically by
   * `@sanity/runtime-cli`), so emit the statically-imported resource-bindings
   * module Brett rewrites at deploy. Defaults to `false`, so a normal
   * `sanity build`/`dev`/`preview` never emits it.
   */
  isBlueprints?: boolean
  /** The organization the studio is deployed to. Reported with the export usage. */
  organizationId?: string
  /**
   * The id of the application being deployed, reported with the export usage.
   * Defaults to `appId`.
   */
  telemetryAppId?: string

  /** The workbench app's bus identity (`__SANITY_APP_ID__`). */
  workbenchAppId?: string
}

/**
 * Internal build studio that avoids depending on flags for CLI config.
 * @param options - options for the build
 */
export async function buildStudio(
  options: BuildOptions,
): Promise<{mfManifest: Record<string, unknown> | undefined}> {
  buildDebug(`Building studio`)

  const timer = getTimer()
  const {
    api,
    appId,
    determineBasePath,
    eventListener,
    exposes,
    isApp,
    minify,
    outDir,
    output,
    reactCompiler,
    schemaExtraction,
    secretScan,
    sourceMap,
    stats,
    unattendedMode,
    vite,
    workDir,
  } = options
  const defaultOutputDir = path.resolve(path.join(workDir, 'dist'))
  const outputDir = path.resolve(outDir || defaultOutputDir)

  await checkStudioDependencyVersions(workDir, output)

  // If the check resulted in a dependency install, the CLI command will be re-run,
  // thus we want to exit early
  const {installedSanityVersion} = await checkRequiredDependencies({
    isApp,
    workDir,

    ...eventListener,
  })

  let autoUpdatesEnabled = options.autoUpdatesEnabled

  let autoUpdatesImports = {}
  let autoUpdatesCssUrls: string[] = []

  if (autoUpdatesEnabled) {
    // Get the clean version without build metadata: https://semver.org/#spec-item-10
    const cleanSanityVersion = semverParse(installedSanityVersion)?.version
    if (!cleanSanityVersion) {
      throw new Error(`Failed to parse installed Sanity version: ${installedSanityVersion}`)
    }

    output.log(`${logSymbols.info} Building with auto-updates enabled`)

    // Warn if auto updates enabled but no appId configured
    options.checkAppId()

    const installedVisionVersion = await getLocalPackageVersion('@sanity/vision', workDir)
    const cleanVisionVersion = installedVisionVersion
      ? semverParse(installedVisionVersion)?.version
      : undefined

    const sanityDependencies = [
      {cssFile: 'index.css', name: 'sanity', version: cleanSanityVersion},
      ...(cleanVisionVersion
        ? [{cssFile: 'index.css', name: '@sanity/vision' as const, version: cleanVisionVersion}]
        : [{name: '@sanity/vision' as const, version: cleanSanityVersion}]),
    ]
    autoUpdatesImports = getAutoUpdatesImportMap(sanityDependencies, {appId})

    autoUpdatesCssUrls = getAutoUpdatesCssUrls(sanityDependencies, {appId})

    // Check the versions
    const {
      mismatched,
      unavailable = [],
      unresolvedPrerelease,
    } = await options.compareDependencyVersions(sanityDependencies)

    if (unavailable.length > 0) {
      output.warn(getUnavailableVersionsWarning(unavailable))
    }

    if (unresolvedPrerelease.length > 0) {
      await handlePrereleaseVersions({
        unattendedMode,
        unresolvedPrerelease,

        ...eventListener,
      })
      autoUpdatesImports = {}
      autoUpdatesCssUrls = []
      autoUpdatesEnabled = false
    }

    if (mismatched.length > 0 && autoUpdatesEnabled) {
      const versionMismatchWarning =
        `The following local package versions are different from the versions currently served at runtime.\n` +
        `When using auto updates, we recommend that you test locally with the same versions before deploying. \n\n` +
        `${mismatched.map((mod) => ` - ${mod.pkg} (local version: ${mod.installed}, runtime version: ${mod.remote})`).join('\n')}`

      const {
        onVersionMismatchInInteractiveAutoUpdate = () => ({stopBuild: true}),
        onVersionMismatchInNonInteractiveAutoUpdate = () => {},
      } = eventListener

      // If it is non-interactive or in unattended mode, we don't want to prompt
      if (isInteractive() && !unattendedMode) {
        const {stopBuild} = await onVersionMismatchInInteractiveAutoUpdate({
          mismatched,
          versionMismatchWarning,
        })
        if (stopBuild) return {mfManifest: undefined}
      } else {
        // if non-interactive or unattended, just show the warning
        onVersionMismatchInNonInteractiveAutoUpdate({versionMismatchWarning})
      }
    }
  }

  const envVars = getStudioEnvironmentVariables()
  logPublicEnvironmentVariables(output, Object.keys(envVars), 'studio')
  const knownSecrets = warnAboutSecretEnvironmentVariables(output, envVars, 'studio', {
    allowedKeys: secretScan?.allowEnvironmentVariables,
    onDetect: secretScan?.onDetect,
  })

  let shouldClean = true
  if (outputDir !== defaultOutputDir && !unattendedMode && isInteractive()) {
    const {onInteractiveNonDefaultOutputDir = () => ({shouldClean: true})} = eventListener
    ;({shouldClean} = await onInteractiveNonDefaultOutputDir({
      message: `Do you want to delete the existing directory (${outputDir}) first?`,
    }))
  }

  // Determine base path for built studio
  const basePath = determineBasePath()

  if (schemaExtraction?.enabled) {
    output.log(`${logSymbols.info} Building with schema extraction enabled`)
  }

  if (shouldClean) {
    const {onCleanOutputDirEnd = () => {}, onCleanOutputDirStart = () => {}} = eventListener
    timer.start('cleanOutputFolder')
    onCleanOutputDirStart({message: 'Clean output folder'})

    await rm(outputDir, {force: true, recursive: true})
    const cleanDuration = timer.end('cleanOutputFolder')

    onCleanOutputDirEnd({
      message: `Clean output folder (${cleanDuration.toFixed(0)}ms)`,
    })
  }

  const {onBuildEnd = () => {}, onBuildFail = () => {}, onBuildStart = () => {}} = eventListener

  onBuildStart({message: `Build Sanity Studio`})

  const trace = getCliTelemetry().trace(StudioBuildTrace)
  trace.start()

  const exportUsageTrace = getCliTelemetry().trace(StudioExportUsageTrace)
  exportUsageTrace.start()
  const exportUsage = createExportUsageCollector({deprecated: await readDeprecatedExports(workDir)})

  let autoUpdates
  if (autoUpdatesEnabled) {
    autoUpdates = {
      cssUrls: autoUpdatesCssUrls,
      imports: autoUpdatesImports,
      vendor: await resolveVendorBuildConfig({cwd: workDir, isApp: false}),
    }
  }

  try {
    timer.start('bundleStudio')

    const bundle = await buildStaticFiles({
      additionalPlugins: options.additionalPlugins,
      apiPreconnectOrigin: isApp ? undefined : getApiPreconnectOrigin(api),
      autoUpdates,
      basePath,
      cwd: workDir,
      documentComponent: options.documentComponent,
      exportUsage,
      exposes,
      isBlueprints: options.isBlueprints,
      isWorkbenchApp: options.isWorkbenchApp,
      minify,
      outputDir,
      reactCompiler,
      schemaExtraction,
      sourceMap,
      vite,
      workbenchAppId: options.workbenchAppId,
    })
    const mfManifest = options.isWorkbenchApp ? await readBuiltManifest(outputDir) : undefined

    trace.log({
      outputSize: bundle.chunks
        .flatMap((chunk) => chunk.modules.flatMap((mod) => mod.renderedLength))
        .reduce((sum, n) => sum + n, 0),
    })
    const buildDuration = timer.end('bundleStudio')

    onBuildEnd({message: `Build Sanity Studio (${buildDuration.toFixed(0)}ms)`})

    await warnAboutSecretsInBuildOutput(output, outputDir, 'studio', {
      ignoredValues: knownSecrets,
      onDetect: secretScan?.onDetect,
    })

    trace.complete()

    const usage = exportUsage.getUsage(installedSanityVersion)
    exportUsageTrace.log({
      ...usage,
      appId: options.telemetryAppId ?? appId,
      autoUpdates: autoUpdatesEnabled,
      calledFromDeploy: Boolean(options.calledFromDeploy),
      organizationId: options.organizationId,
    })
    exportUsageTrace.complete()
    await writeExportUsageFile(outputDir, usage)

    if (stats) {
      output.log('\nLargest module files:')
      output.log(formatModuleSizes(sortModulesBySize(bundle.chunks).slice(0, 15)))
    }
    return {mfManifest}
  } catch (error) {
    trace.error(error)
    exportUsageTrace.error(error)
    const message = error instanceof Error ? error.message : String(error)
    buildDebug(`Failed to build Sanity Studio`, {error})
    onBuildFail({message: `Failed to build Sanity Studio: ${message}`})
    return {mfManifest: undefined}
  }
}

/**
 * Writes the export usage into the build output, where `sanity deploy` uploads it with the studio.
 * Skipped when `DO_NOT_TRACK` is set, and never fails the build.
 */
async function writeExportUsageFile(outputDir: string, usage: ExportUsage): Promise<void> {
  if (isTrueish(process.env.DO_NOT_TRACK)) return

  try {
    const staticDir = path.join(outputDir, 'static')
    await mkdir(staticDir, {recursive: true})
    await writeFile(
      path.join(staticDir, EXPORT_USAGE_FILE_NAME),
      `${JSON.stringify(usage, null, 2)}\n`,
    )
  } catch (error) {
    buildDebug('Failed to write export usage file', {error})
  }
}
