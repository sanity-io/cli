// Pure in-memory implementation. Widely exported.
/**
 * Gets a Sanity environment variable, preferring the `SANITY_PUBLIC_` prefix over the
 * deprecated app (`SANITY_APP_`) or studio (`SANITY_STUDIO_`) prefix.
 *
 * @param suffix - The suffix for the environment variable (e.g., 'SERVER_HOSTNAME')
 * @param isApp - Whether to fall back to the app prefix (SANITY_APP_) or studio prefix (SANITY_STUDIO_)
 * @returns The value of the environment variable, or undefined if not set
 *
 * @example
 * ```ts
 * // SANITY_PUBLIC_SERVER_HOSTNAME, or SANITY_STUDIO_SERVER_HOSTNAME
 * const studioHostname = getSanityEnvVar('SERVER_HOSTNAME', false)
 *
 * // SANITY_PUBLIC_SERVER_HOSTNAME, or SANITY_APP_SERVER_HOSTNAME
 * const appHostname = getSanityEnvVar('SERVER_HOSTNAME', true)
 * ```
 *
 * @internal
 */
export function getSanityEnvVar(suffix: string, isApp: boolean): string | undefined {
  const legacyPrefix = isApp ? 'SANITY_APP_' : 'SANITY_STUDIO_'
  return process.env[`SANITY_PUBLIC_${suffix}`] ?? process.env[`${legacyPrefix}${suffix}`]
}
