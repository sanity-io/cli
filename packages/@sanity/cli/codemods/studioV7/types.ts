/**
 * The shape of `data.generated.json`, which `scripts/studio-v7/generate.ts` writes from the v6 to v7
 * export changes manifest in the `sanity` repo. Don't edit the JSON by hand: regenerate it.
 */
export interface StudioV7Data {
  moved: MovedExport[]
  /**
   * Version ranges Studio v7 needs: every package released with `sanity`, which share its major,
   * and the peer dependencies of `sanity`.
   */
  packages: {pinned: Record<string, string>}
  removed: RemovedExport[]
  /** Where the data came from, for the report and for reviewing a regeneration. */
  source: {generatedAt: string; manifestCommit: string; range: string}

  /** Import paths v7 no longer has at all, such as `sanity/desk`. */
  removedEntries?: string[]
}

export type ExportKind = 'runtime' | 'type' | 'unknown'

export interface MovedExport {
  /** The v6 import path. */
  from: string
  /** Moved into a `sanity/_dangerously_use_private_internals_that_do_not_follow_semver` entry. */
  internal: boolean
  kind: ExportKind
  /** The name on v6. */
  name: string
  /** How to import it on v7, from the v7 tombstone. */
  note: string
  /** The v7 import path. */
  to: string

  /** The v7 name, when the move also renames it. */
  toName?: string
}

export interface RemovedExport {
  /** The v6 import path. */
  from: string
  kind: ExportKind
  /** The v6 name. */
  name: string
  /** What to do instead, enriched from the pull request that removed it. */
  note: string

  /** The `sanity` pull request that removed it. */
  pr?: number
  /** An export with the same shape that replaces it, approved for the codemod to apply. */
  replacement?: {from: string; kind: Exclude<ExportKind, 'unknown'>; name: string}
}

export interface MovedFinding {
  file: string
  from: string
  internal: boolean
  line: number
  name: string
  note: string
  to: string
  type: 'moved'

  /** The new name is taken in the file, so the import keeps the old one as an alias. */
  keptName?: true
  toName?: string
}

export interface RemovedUnusedFinding {
  file: string
  from: string
  line: number
  name: string
  type: 'removed-unused'
}

export interface RemovedInUseFinding {
  file: string
  from: string
  line: number
  name: string
  note: string
  type: 'removed-in-use'

  pr?: number
}

export interface ReplacedFinding {
  file: string
  from: string
  line: number
  name: string
  note: string
  /** The import path of the replacement. */
  to: string
  /** The name of the replacement. */
  toName: string
  type: 'replaced'

  /** The new name is taken in the file, so the import keeps the old one as an alias. */
  keptName?: true
}

/** A use of a changed module the codemod can't rewrite safely. */
export interface UnsupportedFinding {
  file: string
  from: string
  line: number
  /** A changed export the code reaches, or `*` when it can't tell which ones. */
  name: string
  reason:
    | 'declare-module'
    | 'dynamic-import'
    | 'export-all'
    | 'import-equals'
    | 'import-type'
    | 'module-path'
    | 'namespace'
    | 'require'
    | 'side-effect'
  type: 'unsupported'

  /** The export's note, when `name` is one, or what changed in the module when it's `*`. */
  note?: string
  /** Whether v7 has no `from` entry at all, so every use of it breaks. */
  removedEntry?: boolean
}

/** What a config migration did, or what it left for the user. */
export interface ConfigFinding {
  /** `manual` when the user has to make the change. */
  action: 'applied' | 'manual'
  file: string
  line: number
  message: string
  /** The config migration's id. */
  migration: string
  pr: number
  type: 'config'

  /** Read from the loaded config, not the source: a source finding about its plugin supersedes it. */
  loaded?: true
  /** The `name` of the plugin it's about, when it's about options a plugin sets. */
  plugin?: string
}

/**
 * A file that reads icons from the root of `@sanity/icons`, in a package whose version has them
 * nowhere else. `finalize` lists these files in its note on the package, not as findings.
 */
export interface RootIconsFinding {
  file: string
  /** The directory of the package that declares that version. */
  package: string
  type: 'root-icons'
}

/**
 * A file that already had the path of an icon, such as one an earlier run changed before it
 * stopped. `finalize` adds `@sanity/icons` to the project for it, and doesn't report it.
 */
export interface IconPathsFinding {
  file: string
  /** The directory of the package whose `@sanity/icons` the file uses. */
  package: string
  type: 'icon-paths'
}

/** One line of the JSONL report the transform writes and `finalize` reads. */
export type Finding =
  | ConfigFinding
  | IconPathsFinding
  | MovedFinding
  | RemovedInUseFinding
  | RemovedUnusedFinding
  | ReplacedFinding
  | RootIconsFinding
  | UnsupportedFinding
