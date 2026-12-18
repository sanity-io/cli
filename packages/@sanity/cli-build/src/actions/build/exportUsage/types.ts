export type ExportUsageKind = 'deprecated' | 'internal'

/**
 * Deprecated runtime export names, keyed by public entry (eg `sanity` or `sanity/structure`).
 *
 * @internal
 */
export type DeprecatedExports = Record<string, string[]>

/**
 * Identifiers a studio imports from sanity internals, or that are marked `@deprecated`.
 * Shared by the telemetry trace and `static/sanity-export-usage.json`.
 *
 * @internal
 */
export interface ExportUsage {
  imports: Array<{
    /** Import specifier, eg `sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy` */
    entry: string
    /** `project`, or `name@version` of the npm package that imports it */
    importers: string[]
    kind: ExportUsageKind
    /** Imported name, `default`, or `*` for namespace and dynamic imports */
    name: string
  }>
  sanityVersion: string
  version: 1

  /** Set when more distinct imports were found than are reported */
  truncated?: boolean
}
