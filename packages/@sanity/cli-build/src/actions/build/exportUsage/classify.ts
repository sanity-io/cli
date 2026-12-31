import {type DeprecatedExports, type ExportUsageKind} from './types.js'

export const INTERNALS_ENTRY = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'

/**
 * Decides whether an import is worth reporting.
 *
 * @param entry - Import specifier, eg `sanity/structure`
 * @param name - Imported name
 * @param deprecated - Deprecated names per public entry
 * @returns The kind of usage, or `undefined` for imports that are not tracked
 * @internal
 */
export function classify(
  entry: string,
  name: string,
  deprecated: DeprecatedExports,
): ExportUsageKind | undefined {
  if (entry === INTERNALS_ENTRY || entry.startsWith(`${INTERNALS_ENTRY}/`)) return 'internal'
  if (Object.hasOwn(deprecated, entry) && deprecated[entry].includes(name)) return 'deprecated'
  return undefined
}
