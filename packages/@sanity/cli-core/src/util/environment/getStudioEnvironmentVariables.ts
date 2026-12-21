import {doImport} from '../doImport.js'
import {resolveLocalPackagePath} from '../resolveLocalPackage.js'

const PUBLIC_ENV_PREFIX = 'SANITY_PUBLIC_'

/**
 * Loads the `getStudioEnvironmentVariables` function from the studio's
 * installed `sanity` package and returns the environment variables,
 * overlaying `SANITY_PUBLIC_*` variables and mirroring each under the
 * deprecated prefix so older `sanity` versions and legacy `process.env`
 * reads keep working.
 *
 * This is used to ensure we're using the same version of environment variable
 * logic as the studio itself.
 *
 * @param rootPath - The root path of the Sanity Studio project
 * @param legacyPrefix - Deprecated prefix to alias `SANITY_PUBLIC_*` variables under
 * @returns Object containing studio environment variables
 * @internal
 */
export async function getStudioEnvironmentVariables(
  rootPath: string,
  legacyPrefix: 'SANITY_APP_' | 'SANITY_STUDIO_' = 'SANITY_STUDIO_',
): Promise<Record<string, string>> {
  // Load `getStudioEnvironmentVariables` from the `sanity/cli` module installed
  // relative to where the studio is located, instead of resolving from where this CLI is
  // running, in order to ensure we're using the same version as the studio would.
  const sanityCliUrl = resolveLocalPackagePath('sanity/cli', rootPath)
  try {
    const {getStudioEnvironmentVariables: getEnvVars} = await doImport(sanityCliUrl.href)
    if (typeof getEnvVars !== 'function') {
      throw new TypeError(
        'Expected `getStudioEnvironmentVariables` from `sanity/cli` to be a function',
      )
    }
    const envVars: Record<string, string> = {...(await getEnvVars(rootPath))}
    for (const [key, value] of Object.entries(process.env)) {
      if (key.startsWith(PUBLIC_ENV_PREFIX) && value !== undefined) {
        envVars[key] = value
      }
    }
    for (const [key, value] of Object.entries(envVars)) {
      if (key.startsWith(PUBLIC_ENV_PREFIX)) {
        envVars[`${legacyPrefix}${key.slice(PUBLIC_ENV_PREFIX.length)}`] = value
      }
    }
    return envVars
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    throw new Error(
      `Failed to import getStudioEnvironmentVariables from sanity/cli module: ${message}`,
      {cause: err},
    )
  }
}
