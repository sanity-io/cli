import {
  type ExportKind,
  type MovedExport,
  type RemovedExport,
  type StudioV7Data,
} from '../../../../codemods/studioV7/types.js'

/**
 * One entry of `v6-v7-export-changes.json`, which `@repo/test-dts-exports` writes on the `sanity`
 * repo's v7 branch. Only the fields the generator reads.
 */
interface ManifestChange {
  fate: 'kept' | 'moved' | 'removed'
  from: string
  kind: ExportKind
  name: string

  note?: string
  /** For `removed`: the pull request that removed it. */
  pullRequest?: {number: number; url: string}
  /** For `removed`: why v7 removed it. A `renamed` note names the export that replaces it. */
  reason?: 'code-deleted' | 'internal-only' | 'renamed' | 'superseded'
  to?: string
  toName?: string
}

export interface Manifest {
  changes: ManifestChange[]
}

/**
 * `scripts/studio-v7/migration-steps.json`: what the generator skill learned from the pull
 * requests in the range, and what reviewers decided. The generator reads `exports`; `pullRequests`
 * is the skill's cache, so a regeneration only reads pull requests that are new or edited.
 */
export interface MigrationSteps {
  /** Enrichment for removed exports, keyed by `from:name`. */
  exports: Record<string, ExportOverride>
  /** Keyed by pull request number. */
  pullRequests: Record<string, PullRequestStep>
  /** The commit range the cache covers, such as `origin/main..origin/next-major`. */
  range: string

  /** Additional guidance for moved exports, keyed by from:name. */
  movedExportNotes?: Record<string, string>
}

interface ExportOverride {
  /**
   * A reviewer checked that the replacement is a drop-in for every use. A removal the manifest
   * calls `renamed` is approved unless this is `false`.
   */
  approved?: boolean
  /** What to do instead, for this export, from the notes of the pull request that removed it. */
  note?: string
  pr?: number
  /** An export with the same shape that replaces it. Applied only once `approved`. */
  replacement?: {from: string; kind: 'runtime' | 'type'; name: string}
}

interface PullRequestStep {
  classification:
    | 'automatable'
    | 'covered-by-manifest'
    | 'manual'
    | 'no-user-impact'
    | 'replacement'
  /** A hash of the pull request's "Notes for release", to tell when they change. */
  notesHash: string
  /** What users need to know, in one or two sentences, without customer details. */
  summary: string
  title: string

  /** A reviewer's call on the classification, kept until the notes change. */
  decision?: 'approved' | 'rejected'
  /** The ids of the config migrations that implement an automatable step. */
  migrations?: string[]
}

// Code point order, not `localeCompare`, so every machine writes the same file
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
const byPathAndName = (a: {from: string; name: string}, b: {from: string; name: string}) =>
  compare(a.from, b.from) || compare(a.name, b.name)

/** The fields of a `package.json` in the `sanity` repo that decide the pinned versions. */
export interface RepoPackage {
  name?: string
  peerDependencies?: Record<string, string>
  private?: boolean
  version?: string
}

/**
 * The versions Studio v7 needs: the packages the `sanity` repo releases together with `sanity`
 * (same version), at `^<major>`, and the peer dependencies of `sanity` at the range it declares.
 */
export function pinnedVersions(packages: RepoPackage[], major: number): Record<string, string> {
  const pinned: Record<string, string> = {}
  const studio = packages.find((manifest) => manifest.name === 'sanity')
  for (const manifest of packages) {
    if (manifest.name && !manifest.private && manifest.version === studio?.version) {
      pinned[manifest.name] = `^${major}`
    }
  }
  for (const [name, range] of Object.entries(studio?.peerDependencies ?? {})) {
    pinned[name] ??= range
  }
  return Object.fromEntries(Object.entries(pinned).toSorted(([a], [b]) => compare(a, b)))
}

export interface DataSource {
  generatedAt: string
  manifestCommit: string
  range: string
}

const INTERNALS = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver'
const IDENTIFIER = String.raw`[A-Za-z_$][\w$]*`
// The first "`New` from `entry`" in the note, such as "Use `New` from `sanity` instead",
// "Import `{New}` from `sanity/_singletons`" or "`New` from `sanity` has the same options"
const RENAMED_TO = new RegExp(String.raw`\`\{?(${IDENTIFIER})\}?\` from \`([^\`]+)\``)

/** The export a `renamed` removal's note points to. */
function renamedTo(change: ManifestChange): ExportOverride['replacement'] | undefined {
  const match = change.note ? RENAMED_TO.exec(change.note) : null
  if (!match?.[1] || !match[2]) return undefined
  return {from: match[2], kind: change.kind === 'type' ? 'type' : 'runtime', name: match[1]}
}
const GENERIC_REMOVAL = 'Removed in v7.'

const exportKey = (from: string, name: string) => `${from}:${name}`

/**
 * Builds the codemod's data from the manifest and the reviewed migration steps. Returns the
 * problems that make the steps disagree with the manifest; the data is only valid without any.
 */
/** The import paths a `sanity` manifest's `exports` map provides, such as `sanity/desk`. */
function entriesOf(manifest: {exports?: Record<string, unknown>}): Set<string> {
  return new Set(
    Object.keys(manifest.exports ?? {})
      .filter((key) => key.startsWith('.') && !/\.(?:css|json)$/.test(key) && !key.includes('*'))
      .map((key) => (key === '.' ? 'sanity' : `sanity/${key.slice(2)}`)),
  )
}

/** The import paths `sanity` has on the base branch and no longer has on the v7 branch. */
export function removedEntries(
  base: {exports?: Record<string, unknown>},
  next: {exports?: Record<string, unknown>},
): string[] {
  const kept = entriesOf(next)
  return [...entriesOf(base)].filter((entry) => !kept.has(entry)).toSorted(compare)
}

export function buildData(
  manifest: Manifest,
  steps: Pick<MigrationSteps, 'exports' | 'movedExportNotes'>,
  source: DataSource,
  pinned: Record<string, string> = {},
  removedEntryPaths: string[] = [],
): {data: StudioV7Data; problems: string[]} {
  const problems: string[] = []
  const moved: MovedExport[] = []
  const removed: RemovedExport[] = []
  const movedKeys = new Set<string>()
  const removedKeys = new Set<string>()

  for (const change of manifest.changes) {
    if (change.fate === 'moved') {
      if (!change.to) {
        problems.push(
          `${exportKey(change.from, change.name)} is moved, but the manifest has no \`to\`.`,
        )
        continue
      }
      const key = exportKey(change.from, change.name)
      movedKeys.add(key)
      const additionalNote = steps.movedExportNotes?.[key]
      const moveNote =
        change.note ??
        `Moved to \`${change.to}\`${change.toName ? ` as \`${change.toName}\`` : ''}.`
      moved.push({
        from: change.from,
        internal: change.to === INTERNALS || change.to.startsWith(`${INTERNALS}/`),
        kind: change.kind,
        name: change.name,
        note: additionalNote ? moveNote + ' ' + additionalNote : moveNote,
        to: change.to,
        ...(change.toName && change.toName !== change.name ? {toName: change.toName} : {}),
      })
    } else if (change.fate === 'removed') {
      const key = exportKey(change.from, change.name)
      removedKeys.add(key)
      const override = steps.exports[key]
      const renamed = change.reason === 'renamed' ? renamedTo(change) : undefined
      if (change.reason === 'renamed' && !renamed && !override?.replacement) {
        problems.push(`${key} is renamed, but its note doesn't name the export that replaces it.`)
      }
      const replacement = override?.replacement ?? renamed
      const approved = override?.approved ?? (renamed !== undefined && !override?.replacement)
      if (approved && !replacement) {
        problems.push(`${key} is approved, but has no replacement.`)
      }
      const pr = override?.pr ?? change.pullRequest?.number
      removed.push({
        from: change.from,
        kind: change.kind,
        name: change.name,
        note: override?.note ?? change.note ?? GENERIC_REMOVAL,
        ...(pr ? {pr} : {}),
        ...(approved && replacement ? {replacement} : {}),
      })
    }
  }

  for (const key of Object.keys(steps.exports)) {
    if (!removedKeys.has(key)) {
      problems.push(`${key} has migration steps, but the manifest doesn't list it as removed.`)
    }
  }

  for (const key of Object.keys(steps.movedExportNotes ?? {})) {
    if (!movedKeys.has(key)) {
      problems.push(`${key} has migration notes, but the manifest does not list it as moved.`)
    }
  }

  return {
    data: {
      moved: moved.toSorted(byPathAndName),
      packages: {pinned},
      removed: removed.toSorted(byPathAndName),
      ...(removedEntryPaths.length > 0 ? {removedEntries: removedEntryPaths} : {}),
      source,
    },
    problems,
  }
}

/** Removed exports whose note says no more than that they're gone, for the skill to enrich. */
export function unexplainedRemovals(data: StudioV7Data): RemovedExport[] {
  return data.removed.filter((entry) => entry.note === GENERIC_REMOVAL)
}
