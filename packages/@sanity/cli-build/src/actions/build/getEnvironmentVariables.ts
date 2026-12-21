import {loadEnv} from 'vite'

/**
 * Prefix for environment variables that are exposed to studio and app bundles.
 *
 * @internal
 */
export const publicEnvPrefix = 'SANITY_PUBLIC_'

/**
 * Deprecated prefixes that still expose environment variables to the bundle,
 * until the next major version.
 *
 * @internal
 */
export const legacyEnvPrefixes = {app: 'SANITY_APP_', studio: 'SANITY_STUDIO_'} as const

type BuildTarget = keyof typeof legacyEnvPrefixes

/**
 * The params for the `getStudioEnvironmentVariables` and `getAppEnvironmentVariables` function
 * that gets Studio/App-focused environment variables.
 *
 * @public
 */
export interface StudioEnvVariablesOptions {
  /**
   * When specified includes environment variables from dotenv files (`.env`), in the same way the studio does.
   * A `mode` must be specified, usually `development`
   * or `production`, which will load the corresponding `.env.development` or `.env.production`.
   * To specify where to look for the dotenv files, specify `options.envFile.envDir`.
   */
  envFile?: false | {envDir?: string; mode: string}
  /**
   * When specified, JSON-encodes the values, which is handy if you want to pass
   * this to a bundlers hardcoded defines, such as Vite's `define` or Webpack's `DefinePlugin`.
   */
  jsonEncode?: boolean
  /**
   * When specified, also returns each `SANITY_PUBLIC_` variable under the deprecated
   * prefix (`SANITY_STUDIO_` for studios, `SANITY_APP_` for apps), so code that reads
   * the old name keeps working. If both names are set, the `SANITY_PUBLIC_` value wins.
   * Use this for bundler defines.
   */
  legacyAliases?: boolean
  /**
   * When specified adds a prefix to the environment variable keys,
   * eg: `getStudioEnvironmentVariables({prefix: 'process.env.'})`
   */
  prefix?: string
}

/**
 * Get environment variables prefixed with SANITY_PUBLIC_ or the deprecated
 * SANITY_STUDIO_, as an object.
 *
 * @param options - Options for the environment variable loading
 *  {@link StudioEnvVariablesOptions}
 * @returns Object of studio environment variables
 *
 * @example
 * ```tsx
 * getStudioEnvironmentVariables({prefix: 'process.env.', jsonEncode: true})
 * ```
 *
 * @public
 */
export function getStudioEnvironmentVariables(
  options: StudioEnvVariablesOptions = {},
): Record<string, string> {
  return getEnvironmentVariables(options, 'studio')
}

/**
 * Get environment variables prefixed with SANITY_PUBLIC_ or the deprecated
 * SANITY_APP_, as an object.
 *
 * @param options - Options for the environment variable loading
 *  {@link StudioEnvVariablesOptions}
 * @returns Object of app environment variables
 *
 * @internal
 */
export function getAppEnvironmentVariables(
  options: StudioEnvVariablesOptions = {},
): Record<string, string> {
  return getEnvironmentVariables(options, 'app')
}

function getEnvironmentVariables(
  options: StudioEnvVariablesOptions,
  target: BuildTarget,
): Record<string, string> {
  const {envFile = false, jsonEncode = false, legacyAliases = false, prefix = ''} = options
  const legacyPrefix = legacyEnvPrefixes[target]
  const fullEnv = envFile
    ? {
        ...process.env,
        ...loadEnv(envFile.mode, envFile.envDir || process.cwd(), [publicEnvPrefix, legacyPrefix]),
      }
    : process.env

  const env: Record<string, string> = {}
  for (const key in fullEnv) {
    if (key.startsWith(publicEnvPrefix) || key.startsWith(legacyPrefix)) {
      env[key] = fullEnv[key] || ''
    }
  }

  if (legacyAliases) {
    for (const key of Object.keys(env)) {
      if (key.startsWith(publicEnvPrefix)) {
        env[`${legacyPrefix}${key.slice(publicEnvPrefix.length)}`] = env[key]
      }
    }
  }

  return Object.fromEntries(
    Object.entries(env).map(([key, value]) => [
      `${prefix}${key}`,
      jsonEncode ? JSON.stringify(value) : value,
    ]),
  )
}
