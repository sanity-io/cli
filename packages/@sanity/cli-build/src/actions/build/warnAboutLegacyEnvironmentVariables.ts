import {type Output} from '@sanity/cli-core/types'

import {legacyEnvPrefixes, publicEnvPrefix} from './getEnvironmentVariables.js'

/**
 * Warns about environment variables that use the deprecated `SANITY_STUDIO_` or
 * `SANITY_APP_` prefix, with the `SANITY_PUBLIC_` name to rename each one to.
 * Also warns when both names are set with different values, since the
 * `SANITY_PUBLIC_` value wins.
 *
 * @internal
 */
export function warnAboutLegacyEnvironmentVariables(
  output: Output,
  env: Record<string, string>,
  target: 'app' | 'studio',
): void {
  const legacyPrefix = legacyEnvPrefixes[target]
  const legacyKeys = Object.keys(env)
    .filter((key) => key.startsWith(legacyPrefix))
    .toSorted()
  if (legacyKeys.length === 0) return

  const lines = legacyKeys.map((key) => {
    const publicKey = `${publicEnvPrefix}${key.slice(legacyPrefix.length)}`
    if (env[publicKey] === undefined) return `  - ${key} → ${publicKey}`
    return env[publicKey] === env[key]
      ? `  - ${key}: remove it, ${publicKey} is already set`
      : `  - ${key}: ignored, because ${publicKey} is set to a different value`
  })

  output.warn(
    [
      `The ${legacyPrefix} prefix is deprecated and will stop working in the next major version. Rename these environment variables to use ${publicEnvPrefix}:`,
      ...lines,
      `After you rename them, code that reads process.env.${legacyPrefix}* keeps working until the next major version.`,
    ].join('\n'),
  )
}
