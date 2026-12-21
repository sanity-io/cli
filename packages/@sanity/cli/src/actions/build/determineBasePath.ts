import {type CliConfig, getSanityEnvVar, type Output} from '@sanity/cli-core'

/**
 * Finds the basepath given conditions
 *
 * @internal
 */
export function determineBasePath(
  cliConfig: CliConfig,
  type: 'app' | 'studio',
  output?: Output,
): string {
  // Determine base path for built studio
  let basePath = '/'
  const envBasePath = getSanityEnvVar('BASEPATH', type === 'app')
  const configBasePath = cliConfig?.project?.basePath

  if (envBasePath) {
    // Environment variable (SANITY_PUBLIC_BASEPATH, or the deprecated SANITY_APP_BASEPATH or SANITY_STUDIO_BASEPATH)
    basePath = envBasePath
  } else if (configBasePath) {
    // `sanity.cli.ts`
    basePath = configBasePath
  }

  if (envBasePath && configBasePath && output) {
    output.warn(
      `Overriding configured base path (${configBasePath}) with value from environment variable (${envBasePath})`,
    )
  }

  return basePath
}
