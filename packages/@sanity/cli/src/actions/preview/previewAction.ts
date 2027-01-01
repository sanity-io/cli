import {SANITY_CACHE_DIR} from '@sanity/cli-build/_internal/build'
import {extractCoreAppManifest} from '@sanity/cli-build/_internal/manifest'
import {type CliConfig, type Output} from '@sanity/cli-core'
import {isWorkbenchApp, isWorkbenchConfig} from '@sanity/workbench-cli'
import {getUpgradeNotice} from '@sanity/workbench-cli/notices'

import {gracefulServerDeath} from '../../server/gracefulServerDeath.js'
import {type PreviewServer, startPreviewServer} from '../../server/previewServer.js'
import {prepareResourceBindings} from '../../server/resourceBindings.js'
import {checkForDeprecatedAppId} from '../../util/appId.js'
import {type CheckoutStack} from '../../util/checkoutBlueprint.js'
import {determineIsApp} from '../../util/determineIsApp.js'
import {resolveReactStrictMode} from '../../util/resolveReactStrictMode.js'
import {extractStudioManifest} from '../manifest/extractStudioManifest.js'
import {type BlueprintMode} from '../targets/blueprintMode.js'
import {getPreviewServerConfig} from './getPreviewServerConfig.js'
import {type PreviewFlags} from './types.js'

interface PreviewActionOptions {
  cliConfig: CliConfig
  flags: PreviewFlags
  outDir: string
  output: Output
  workDir: string

  blueprintDirectory?: string
  /** Blueprints mode hands the bindings to the manifest worker. Defaults to classic. */
  blueprintMode?: BlueprintMode
  onStackResolved?: (stack: CheckoutStack) => void
}

export async function previewAction(
  options: PreviewActionOptions,
): Promise<PreviewServer | {close: () => Promise<void>}> {
  const {blueprintMode = 'classic', cliConfig, flags, outDir, output, workDir} = options

  const config = getPreviewServerConfig({cliConfig, flags, rootDir: outDir, workDir})

  if (isWorkbenchApp(cliConfig?.app) || isWorkbenchConfig(cliConfig?.app)) {
    const isApp = determineIsApp(cliConfig)
    // The built bundle already holds the bindings; this hands them to the manifest extraction
    // worker. Classic mode ignores the Blueprint.
    if (blueprintMode === 'blueprints') {
      await prepareResourceBindings(workDir, {
        blueprintDirectory: options.blueprintDirectory,
        onStackResolved: options.onStackResolved,
      })
    }
    // Lazy so a non-workbench `sanity start` never loads the package. `doImport`
    // is path-based and doesn't apply to a bare specifier.
    // eslint-disable-next-line eslint-js/no-restricted-syntax
    const {startWorkbenchPreview} = await import('@sanity/workbench-cli/preview')
    return startWorkbenchPreview({
      cacheDir: `${SANITY_CACHE_DIR}/vite`,
      checkForDeprecatedAppId: () => checkForDeprecatedAppId({cliConfig, output}),
      cliConfig,
      extractManifest: isApp
        ? ({iconUrl, workDir: wd}) => extractCoreAppManifest({iconUrl, workDir: wd})
        : (params) => extractStudioManifest(params),
      httpHost: config.httpHost,
      httpPort: config.httpPort,
      isApp,
      outDir,
      output,
      reactStrictMode: resolveReactStrictMode(cliConfig) ?? false,
      workDir,
    })
  }

  const upgradeNotice = getUpgradeNotice(cliConfig)
  try {
    const server = await startPreviewServer(config)
    const upgrade = await upgradeNotice
    if (upgrade) output.log(upgrade.text)

    return server
  } catch (err) {
    throw gracefulServerDeath('preview', config.httpHost, config.httpPort, err)
  }
}
