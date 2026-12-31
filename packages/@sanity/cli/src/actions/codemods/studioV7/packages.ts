import {readFileSync} from 'node:fs'
import {access, readFile, realpath} from 'node:fs/promises'
import path from 'node:path'

import {getLocalPackageVersion, type Output, subdebug} from '@sanity/cli-core'
import {gte, intersects, lt, minVersion, satisfies, validRange} from 'semver'
import {glob} from 'tinyglobby'

import {type StudioV7Data} from '../../../../codemods/studioV7/types.js'
import {getPeerDependencies} from '../../../util/packageManager/getPeerDependencies.js'
import {
  getAddCommand,
  getInstallCommand,
  installDeclaredPackages,
  installNewPackages,
} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {
  catalogName,
  type Catalogs,
  type CatalogUpdate,
  readCatalogs,
  resolveCatalog,
  updateCatalogs,
} from './catalog.js'
import {projectPath, type RootIcons} from './findings.js'
import {latestVersion} from './registry.js'
import {installedPackageDir, installedStudioNotes, workspaceStudioNotes} from './studioCopies.js'

const debug = subdebug('codemod:studio-v7:packages')

const DATA_PATH = path.resolve(
  import.meta.dirname,
  '../../../../codemods/studioV7/data.generated.json',
)

/** Versions the studio needs on v7, rather than whatever `latest` points at. */
function pinnedVersions(): Readonly<Record<string, string>> {
  const data: Pick<StudioV7Data, 'packages'> = JSON.parse(readFileSync(DATA_PATH, 'utf8'))
  return data.packages.pinned
}

/** Whether every version `specifier` allows is in `range`, so there's nothing to upgrade. */
function meets(specifier: string, range: string): boolean {
  try {
    const lowest = minVersion(specifier)
    return lowest !== null && satisfies(lowest, range)
  } catch {
    return false
  }
}

/** A registry version, range, or simple dist-tag that can be upgraded under the same name. */
function registrySelector(name: string, specifier: string): string | undefined {
  const namedNpm = `npm:${name}`
  if (specifier === namedNpm) return '*'
  const namedNpmPrefix = `${namedNpm}@`
  if (specifier.startsWith('npm:') && !specifier.startsWith(namedNpmPrefix)) {
    const range = specifier.slice('npm:'.length)
    // Package managers can read an unnamed npm selector as an alias unless it is clearly a range.
    return /[<>=~^*|\s]/.test(range) && validRange(range) !== null ? range : undefined
  }
  const range = specifier.startsWith(namedNpmPrefix)
    ? specifier.slice(namedNpmPrefix.length)
    : specifier
  return validRange(range) !== null || /^[a-z0-9_-]+$/i.test(range) ? range : undefined
}

interface Manifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
  optionalDependencies?: Record<string, string>
  peerDependencies?: Record<string, string>
}

/** Replaced by `sanity/presentation`, which Studio has included since v3. */
const LEGACY_PRESENTATION = '@sanity/presentation'

export interface PackagePlan {
  /** Catalog entries the package manager can't upgrade, for the user to update. */
  catalog: string[]
  /** `name@range` to add or upgrade in `devDependencies`. */
  dev: string[]
  /** `name@range` to add or upgrade in `dependencies`. */
  prod: string[]

  /**
   * Packages listed in both `dependencies` and `devDependencies`, whose `devDependencies` entry
   * the plan leaves as it is: upgrading both would make the package manager move the package, or
   * update one catalog entry twice. The `dependencies` entry is the one upgraded.
   */
  inBoth?: {devCatalog?: string; devSpecifier: string; name: string}[]

  /** Existing packages whose source the codemod must preserve. */
  keptSources?: string[]
}

type Section = keyof Manifest

/** Which catalog each `catalog:` dependency comes from, by section and name. */
export type CatalogUses = ReadonlyMap<string, string>

const useKey = (section: Section, name: string) => `${section}\0${name}`

/** The catalog a dependency in `section` comes from, if it comes from one. */
function catalogOf(uses: CatalogUses, section: Section, name: string): string | undefined {
  return uses.get(useKey(section, name))
}

/** Dependency ranges in Studio 7.0.0. Keep the project's own versions and flag older copies. */
const STUDIO_DEPENDENCIES = {'@sanity/icons': '^5.4.1', '@sanity/ui': '^4.4.16'}

const ICONS = '@sanity/icons'

/** The first version with a path for each icon, next to the root exports that 5.0.0 removed. */
const FIRST_ICON_PATHS = '4.1.0'

/** Whether Studio v7 upgrades `name`: the `@sanity` scope and anything with `sanity` in its name. */
function isSanityPackage(name: string): boolean {
  return name.startsWith('@sanity/') || name.includes('sanity')
}

/**
 * Plans the upgrade of registry packages to their pinned range or latest version.
 * Adds `required` packages to `dependencies` when the project doesn't declare them.
 */
export function planPackages(
  manifest: Manifest,
  required: string[],
  pinned: Readonly<Record<string, string>> = pinnedVersions(),
  inCatalog: CatalogUses = new Map(),
): PackagePlan {
  const plan: PackagePlan = {catalog: [], dev: [], prod: []}
  const inBoth: NonNullable<PackagePlan['inBoth']> = []
  const keptSources = new Set<string>()
  for (const section of SECTIONS) {
    for (const [name, specifier] of Object.entries(manifest[section] ?? {})) {
      if (registrySelector(name, specifier) === undefined) {
        keptSources.add(name)
      }
    }
  }
  // The migrated code imports icon paths, which the range Studio v7 itself needs is known to have
  const ranges: Record<string, string> = {[ICONS]: STUDIO_DEPENDENCIES[ICONS], ...pinned}
  const target = (name: string) => `${name}@${ranges[name] ?? 'latest'}`
  // Each catalog entry once, however many sections use it
  const plannedEntries = new Set<string>()

  for (const [group, section, dependencies] of [
    ['prod', 'dependencies', manifest.dependencies],
    ['dev', 'devDependencies', manifest.devDependencies],
  ] as const) {
    for (const [name, specifier] of Object.entries(dependencies ?? {})) {
      const pin = pinned[name]
      const upgraded = isSanityPackage(name) || pin !== undefined
      if (!upgraded || keptSources.has(name) || Object.hasOwn(STUDIO_DEPENDENCIES, name)) continue
      const range = registrySelector(name, specifier) ?? specifier
      const catalog = catalogOf(inCatalog, section, name)
      const prodSpecifier = manifest.dependencies?.[name]
      if (section === 'devDependencies' && prodSpecifier !== undefined) {
        // The same catalog entry needs no second update; anything else would conflict
        const prodCatalog = catalogOf(inCatalog, 'dependencies', name)
        const sameEntry = catalog !== undefined && catalog === prodCatalog
        if (!sameEntry && (pin === undefined || !meets(range, pin))) {
          inBoth.push({devSpecifier: specifier, name, ...(catalog ? {devCatalog: catalog} : {})})
        }
        continue
      }
      if (pin !== undefined && meets(range, pin)) continue
      if (catalog === undefined) {
        plan[group].push(target(name))
      } else if (!plannedEntries.has(`${catalog}\0${name}`)) {
        plannedEntries.add(`${catalog}\0${name}`)
        plan.catalog.push(target(name))
      }
    }
  }
  if (inBoth.length > 0) plan.inBoth = inBoth
  const relevantSources = [...keptSources].filter(
    (name) => isSanityPackage(name) || Object.hasOwn(pinned, name) || required.includes(name),
  )
  if (relevantSources.length > 0) plan.keptSources = relevantSources

  const declared = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ])
  for (const name of required) {
    if (!declared.has(name) && !keptSources.has(name)) plan.prod.push(target(name))
  }

  return plan
}

/**
 * The manifest with each `catalog:` range replaced by the range its catalog sets, so versions can
 * be compared, and the catalog each such package comes from. One no catalog defines stays as is.
 */
function withCatalogRanges(
  manifest: Manifest,
  catalogs: Catalogs | undefined,
): {inCatalog: Map<string, string>; manifest: Manifest} {
  const inCatalog = new Map<string, string>()
  const resolve = (section: Section) =>
    manifest[section] &&
    Object.fromEntries(
      Object.entries(manifest[section]).map(([name, specifier]) => {
        const catalog = catalogName(specifier)
        if (catalog === undefined) return [name, specifier]
        inCatalog.set(useKey(section, name), catalog)
        return [name, resolveCatalog(specifier, name, catalogs) ?? specifier]
      }),
    )
  return {
    inCatalog,
    manifest: {
      ...manifest,
      dependencies: resolve('dependencies'),
      devDependencies: resolve('devDependencies'),
      optionalDependencies: resolve('optionalDependencies'),
      peerDependencies: resolve('peerDependencies'),
    },
  }
}

/** Reads the studio's `package.json`, with `catalog:` ranges resolved. */
async function readManifest(workDir: string) {
  const raw: Manifest = JSON.parse(await readFile(path.join(workDir, 'package.json'), 'utf8'))
  const catalogs = await readCatalogs(workDir)
  return {catalogs, ...withCatalogRanges(raw, catalogs)}
}

/**
 * Sets the catalog entries the plan upgrades, in the file that defines them, or on a dry run says
 * what it would set. `latest` becomes the latest version's caret range, since a catalog entry
 * needs a range. Returns notes for the report, and whether it changed the file.
 */
async function upgradeCatalog(
  targets: string[],
  {
    catalogs,
    dry,
    inCatalog,
    manifest,
    workDir,
  }: {
    catalogs: Catalogs | undefined
    dry: boolean
    inCatalog: CatalogUses
    manifest: Manifest
    workDir: string
  },
): Promise<{changed: boolean; notes: string[]}> {
  if (targets.length === 0) return {changed: false, notes: []}
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  const updates: CatalogUpdate[] = []
  const unresolved: string[] = []
  for (const target of targets) {
    const name = nameOf(target)
    const range = target.slice(name.length + 1)
    const latest = range === 'latest' ? await latestVersion(name) : ''
    const to = range === 'latest' ? (latest ? `^${latest}` : '') : range
    const from = declared[name] ?? ''
    if (!catalogs || !to || from.startsWith('catalog:')) unresolved.push(target)
    else {
      // The entry the plan upgrades: the `dependencies` one when the package is in both
      const catalog =
        catalogOf(
          inCatalog,
          manifest.dependencies?.[name] === undefined ? 'devDependencies' : 'dependencies',
          name,
        ) ?? 'default'
      updates.push({catalog, from, name, to})
    }
  }

  const failed = dry || updates.length === 0 ? [] : await updateCatalogs(catalogs!, updates)
  const made = updates.filter((update) => !failed.includes(update))
  const where = catalogs ? projectPath(workDir, catalogs.file.path) || catalogs.file.path : ''
  const list = (entries: CatalogUpdate[]) =>
    entries
      .map(
        ({catalog, from, name, to}) =>
          `\`${name}\` ${from} → ${to}${catalog === 'default' ? '' : ` (catalog \`${catalog}\`)`}`,
      )
      .join(', ')
  const left = [...unresolved, ...failed.map(({name, to}) => `${name}@${to}`)]
  const notes = [
    ...(made.length > 0
      ? [
          `${dry ? 'Would update' : 'Updated'} the catalog in ${where}: ${list(made)}. Every package in the workspace that uses ${made.length === 1 ? 'it' : 'these'} from the catalog gets the new ${made.length === 1 ? 'version' : 'versions'}.`,
        ]
      : []),
    ...(left.length > 0
      ? [
          `Update these in your package manager's catalog, then run its install command: ${left.join(', ')}`,
        ]
      : []),
  ]
  return {changed: !dry && made.length > 0, notes}
}

const SECTIONS = [
  'dependencies',
  'devDependencies',
  'optionalDependencies',
  'peerDependencies',
] as const satisfies Section[]

const declaresIcons = (manifest: Manifest) =>
  SECTIONS.some((section) => manifest[section]?.[ICONS] !== undefined)

/** The ranges the package in `dir` declares that let `@sanity/icons` be a version without icon paths. */
async function olderIconRanges(
  dir: string,
  {inCatalog, manifest}: {inCatalog: CatalogUses; manifest: Manifest},
): Promise<string[]> {
  const installed = await getLocalPackageVersion(ICONS, dir)
  const installedHasPaths = installed !== null && gte(installed, FIRST_ICON_PATHS)
  const hasPaths = (section: Section, range: string) => {
    if (!validRange(range)) return installedHasPaths
    if (gte(minVersion(range)!, FIRST_ICON_PATHS)) return true
    // A peer range is a promise about every version in it, not only the one installed here
    return section !== 'peerDependencies' && installedHasPaths && satisfies(installed, range)
  }
  return SECTIONS.flatMap((section) => {
    const range = manifest[section]?.[ICONS]
    if (range === undefined || hasPaths(section, range)) return []
    const catalog = catalogOf(inCatalog, section, ICONS)
    return [`\`${range}\` in ${section}${catalog ? ` (from the \`${catalog}\` catalog)` : ''}`]
  })
}

/**
 * Whether a package inside the studio that doesn't declare `@sanity/icons` gets a version with
 * icon paths, or `undefined` when it uses the studio's copy.
 */
async function inheritsIconPaths(dir: string, workDir: string): Promise<boolean | undefined> {
  const [installed, copy, studioCopy] = await Promise.all([
    getLocalPackageVersion(ICONS, dir),
    installedPackageDir(ICONS, dir),
    installedPackageDir(ICONS, workDir),
  ])
  if (installed === null) return undefined
  const hasPaths = gte(installed, FIRST_ICON_PATHS)
  if (copy !== studioCopy) return hasPaths
  if (hasPaths) return undefined
  // Installing version 5 for the studio moves the older copy next to the packages that need it, so
  // this one only reaches it when one of those is installed inside it, not next to the studio
  const inside = await glob(['*/package.json', '@*/*/package.json'], {
    cwd: path.join(dir, 'node_modules'),
    followSymbolicLinks: false,
  })
  const installs = await Promise.all(
    inside.map((file) => installedManifest(path.posix.dirname(file), dir)),
  )
  const needsOlder = installs.some((dependency) =>
    (['dependencies', 'optionalDependencies', 'peerDependencies'] as const).some((section) => {
      const range = dependency?.[section]?.[ICONS]
      return range !== undefined && !admits(range, STUDIO_DEPENDENCIES[ICONS])
    }),
  )
  return needsOlder ? false : undefined
}

/**
 * Whether each icon has a path once the packages are upgraded, by directory: the studio's, and
 * those of the packages inside it that don't use the studio's `@sanity/icons`. The upgrade keeps
 * the version a package declares, and adds a current one to a studio that declares none.
 */
export async function iconPathsByPackage(workDir: string): Promise<Record<string, boolean>> {
  // The transform also rewrites files in dot folders and symlinked folders, so look in both
  const manifests = await glob('**/package.json', {
    cwd: workDir,
    dot: true,
    ignore: ['**/node_modules/**'],
  })
  const hasIconPaths = async (dir: string) => {
    const project = await readManifest(dir)
    if (!declaresIcons(project.manifest)) {
      return dir === workDir ? true : inheritsIconPaths(dir, workDir)
    }
    if ((await olderIconRanges(dir, project)).length > 0) return false
    if (dir === workDir) return true
    // npm can keep an older copy in a workspace after its range is raised
    const installed = await getLocalPackageVersion(ICONS, dir)
    return installed === null || gte(installed, FIRST_ICON_PATHS)
  }
  const packages: Record<string, boolean> = {[workDir]: (await hasIconPaths(workDir)) ?? true}
  for (const file of manifests) {
    const dir = path.join(workDir, path.dirname(file))
    if (path.relative(workDir, dir) === '') continue
    try {
      const hasPaths = await hasIconPaths(dir)
      if (hasPaths !== undefined) packages[dir] = hasPaths
    } catch (error) {
      debug('Could not read %s: %o', file, error)
    }
  }
  return packages
}

/**
 * What version 5 of `@sanity/icons` breaks in the package in `dir`, whose `files` read icons from
 * its root, and what to do before another run can move those imports.
 */
async function rootIconsNote(files: string[], dir: string, workDir: string): Promise<string> {
  const file = projectPath(workDir, path.join(dir, 'package.json'))
  const project = await readManifest(dir)
  const older = await olderIconRanges(dir, project)
  let reason = `${file} doesn't declare it, which leaves ${path.dirname(file)} on an older version`
  let fix = `add \`${ICONS}@${STUDIO_DEPENDENCIES[ICONS]}\` to ${file} and install it`
  if (older.length > 0) {
    reason = `${file} allows older versions: ${older.join(', ')}`
    fix = `raise ${older.length === 1 ? 'that range' : 'each of those ranges'} to start at ${FIRST_ICON_PATHS} or later and install`
  } else if (declaresIcons(project.manifest)) {
    reason = `${path.dirname(file)} still has ${await getLocalPackageVersion(ICONS, dir)} installed, which ${file} doesn't allow`
    fix =
      'install a version it allows (npm can keep the older one until you delete `node_modules` and `package-lock.json`)'
  }
  return `Version 5 has no icons at its root, which breaks the imports in ${files.join(', ')}. Each icon has its own path, such as \`${ICONS}/Image\`, only since version ${FIRST_ICON_PATHS}, and ${reason}. To move the imports, first ${fix}, then run this codemod again.`
}

/**
 * Notes on the kept packages the project declares: the version it stays on, whether the migrated
 * code now imports from it, in which case that version has to have what it imports, and which
 * files a newer `@sanity/icons` would break, there and in packages inside the project.
 */
async function keptPackageNotes(
  manifest: Manifest,
  required: string[],
  rootIcons: RootIcons[],
  workDir: string,
): Promise<string[]> {
  const ownRootIcons = rootIcons.find((icons) => icons.package === '')
  const rootNote = ownRootIcons && (await rootIconsNote(ownRootIcons.files, workDir, workDir))
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  const notes: string[] = []
  const studio = Object.keys(STUDIO_DEPENDENCIES).some((name) => declared[name] !== undefined)
    ? await installedManifest('sanity', workDir)
    : undefined
  for (const [name, fallback] of Object.entries(STUDIO_DEPENDENCIES)) {
    const specifier = declared[name]
    if (specifier === undefined) continue
    const installed = await getLocalPackageVersion(name, workDir)
    const range =
      studio?.version && satisfies(studio.version, '^7')
        ? (studio.dependencies?.[name] ?? fallback)
        : fallback
    const lowest = validRange(range) && minVersion(range)
    const current = validRange(installed ?? specifier) && minVersion(installed ?? specifier)
    const kept = `Kept \`${name}\` at the version this project uses (${installed ?? specifier}).`
    let note = kept
    if (lowest && current && lt(current, lowest)) {
      note += ` Studio v7 needs \`${name}@${range}\`. Consider upgrading the project's direct dependency to ${lowest.version}, the lowest version in that range, to avoid installing another copy.`
    }
    if (required.includes(name)) {
      note += ` The migrated code now imports from \`${name}\`, so check that this version has what it imports.`
    }
    if (name === ICONS && rootNote) note += ` ${rootNote}`
    // Nothing to do about a current version, such as the one an earlier run added
    if (note !== kept) notes.push(note)
  }
  if (rootNote && declared[ICONS] === undefined) {
    notes.push(`Kept the \`${ICONS}\` this project uses. ${rootNote}`)
  }
  for (const {files, package: dir} of rootIcons) {
    if (dir === '') continue
    const note = await rootIconsNote(files, path.join(workDir, dir), workDir)
    notes.push(`Kept the \`${ICONS}\` that ${dir} uses. ${note}`)
  }
  return notes
}

/** Whether a peer range admits a version in `range`, prereleases included. */
function admits(peer: string, range: string): boolean {
  if (!validRange(peer) || !validRange(range)) return true
  return intersects(peer, range, {includePrerelease: true})
}

/** Read a resolved package's manifest without loading its code. */
async function installedManifest(
  name: string,
  workDir: string,
): Promise<(Manifest & {version?: string}) | undefined> {
  try {
    const dir = await installedPackageDir(name, workDir)
    if (!dir) return undefined
    return JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
  } catch {
    return undefined
  }
}

/** Plans against the peers the resulting package set can install together. */
async function checkPeers(
  plan: PackagePlan,
  manifest: Manifest,
  {
    pinned,
    required,
    workDir,
  }: {pinned: Readonly<Record<string, string>>; required: string[]; workDir: string},
): Promise<{held: string[]; plan: PackagePlan}> {
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  const latest = [...plan.prod, ...plan.dev, ...plan.catalog].filter((spec) =>
    spec.endsWith('@latest'),
  )
  const candidates = new Set(latest.map((spec) => nameOf(spec)))
  const failures = new Map<string, string>()
  const peerConflicts = new Map<string, string[]>()
  const peers = new Map(
    await Promise.all(
      latest.map(async (spec): Promise<[string, string[]]> => {
        const name = nameOf(spec)
        if (required.includes(name)) return [name, []]
        if (name === LEGACY_PRESENTATION) {
          failures.set(
            name,
            `\`${name}\` isn't needed on Studio v7, which includes Presentation: remove it, and import \`presentationTool\` from \`sanity/presentation\`.`,
          )
          return [name, []]
        }
        try {
          return [name, await getPeerDependencies(spec, workDir)]
        } catch {
          failures.set(name, "its latest version's peer dependencies couldn't be looked up.")
          return [name, []]
        }
      }),
    ),
  )
  for (const name of failures.keys()) candidates.delete(name)

  // Resolve latest versions only for packages used as peers by other upgrade candidates.
  const peerNames = new Set([...peers.values()].flat().map((peer) => nameOf(peer)))
  const versions = new Map(
    await Promise.all(
      [...candidates]
        .filter((name) => peerNames.has(name))
        .map(async (name) => [name, await latestVersion(name)] as const),
    ),
  )

  const conflictsFor = (name: string, usePlannedVersions: boolean) =>
    (peers.get(name) ?? []).filter((peer) => {
      const peerName = nameOf(peer)
      if (!usePlannedVersions && candidates.has(peerName) && versions.get(peerName)) return false
      const target = candidates.has(peerName) ? versions.get(peerName) : undefined
      const range =
        pinned[peerName] ?? (usePlannedVersions ? target : undefined) ?? declared[peerName]
      return range !== undefined && !admits(peer.slice(peerName.length + 1), range)
    })

  const recordConflicts = (entries: [string, string[]][]) => {
    for (const [name, conflicts] of entries) {
      candidates.delete(name)
      peerConflicts.set(name, conflicts)
      failures.set(
        name,
        `its latest version needs ${conflicts.map((conflict) => `\`${conflict}\``).join(', ')}, which doesn't fit the planned upgrade.`,
      )
    }
  }

  recordConflicts(
    [...candidates]
      .map((name): [string, string[]] => [name, conflictsFor(name, false)])
      .filter(([, conflicts]) => conflicts.length > 0),
  )
  while (true) {
    const conflicts = [...candidates]
      .map((name): [string, string[]] => [name, conflictsFor(name, true)])
      .filter(([, incompatible]) => incompatible.length > 0)
    if (conflicts.length === 0) break

    // If a conflicting peer is also held back, its old version may make this upgrade possible.
    const blocked = new Set(conflicts.map(([name]) => name))
    const settled = conflicts.filter(([, peers]) =>
      peers.some((peer) => !blocked.has(nameOf(peer))),
    )
    recordConflicts(settled.length > 0 ? settled : conflicts)
  }

  const studio = pinned.sanity ?? '^7'
  const held = await Promise.all(
    latest.flatMap((spec) => {
      const name = nameOf(spec)
      const reason = failures.get(name)
      if (!reason) return []
      return [
        name === LEGACY_PRESENTATION
          ? reason
          : heldPackageNote(name, reason, peerConflicts.get(name) ?? [], studio, workDir),
      ]
    }),
  )
  const keep = (specs: string[]) => specs.filter((spec) => !failures.has(nameOf(spec)))
  return {
    held,
    plan: {...plan, catalog: keep(plan.catalog), dev: keep(plan.dev), prod: keep(plan.prod)},
  }
}

async function heldPackageNote(
  name: string,
  reason: string,
  conflicts: string[],
  studio: string,
  workDir: string,
): Promise<string> {
  const installed = await installedManifest(name, workDir)
  const dependency = installed?.dependencies?.sanity ?? installed?.optionalDependencies?.sanity
  const peer = installed?.peerDependencies?.sanity
  const preexisting = conflicts.filter((conflict) => {
    const peerName = nameOf(conflict)
    return installed?.peerDependencies?.[peerName] === conflict.slice(peerName.length + 1)
  })
  let kept = `Kept \`${name}\` as it is: ${reason}`
  if (preexisting.length > 0) {
    kept += ` The installed version declares the same peer requirements for ${preexisting.map((peer) => nameOf(peer)).join(', ')}.`
  }
  if (dependency && !admits(dependency, studio)) {
    const migration =
      name === '@sanity/sveltekit'
        ? ' When upgrading from 2.x to 3.x, import handlePreviewMode and PreviewMode from @sanity/sveltekit/preview, and SanityStudio from @sanity/sveltekit/studio.'
        : ''
    return `Studio v7 blocker: the installed \`${name}\` depends on \`sanity@${dependency}\` and can load an older Studio. Upgrade or replace it before shipping. ${kept}${migration}`
  }
  if (peer && !admits(peer, studio)) {
    return `Studio v7 blocker: the installed \`${name}\` requires \`sanity@${peer}\` as a peer. Upgrade or replace it before shipping. ${kept}`
  }
  return `${kept} Verify that the kept version and its dependencies build with \`sanity build --no-auto-updates\`.`
}

/**
 * Packages the studio links locally (`workspace:`, `file:`, `link:`), such as a plugin in the same
 * monorepo, whose `sanity` peer range excludes Studio v7. The codemod doesn't edit their manifests.
 */
async function localPackagesToUpdate(
  manifest: Manifest,
  pinned: Readonly<Record<string, string>>,
  workDir: string,
): Promise<string[]> {
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  const studio = pinned.sanity ?? '^7'
  const notes: string[] = []
  for (const [name, specifier] of Object.entries(declared)) {
    if (!/^(?:workspace|file|link):/.test(specifier)) continue
    const linked = await realpath(path.join(workDir, 'node_modules', name)).catch(() => '')
    if (!linked) continue
    const local: Manifest | null = await readFile(path.join(linked, 'package.json'), 'utf8')
      .then((text) => JSON.parse(text) as Manifest)
      .catch(() => null)
    const peer = local?.peerDependencies?.sanity
    if (!peer || admits(peer, studio)) continue
    notes.push(
      `\`${name}\` (${projectPath(workDir, linked) || linked}) declares \`sanity\` \`${peer}\` as a peer. Run the codemod in that package too, and widen its \`sanity\` ranges to include 7.`,
    )
  }
  return notes
}

/** Whether `workDir` is the root of a pnpm workspace, where pnpm only adds packages with `-w`. */
async function isPnpmWorkspaceRoot(workDir: string): Promise<boolean> {
  return access(path.join(workDir, 'pnpm-workspace.yaml')).then(
    () => true,
    () => false,
  )
}

/**
 * Upgrades the project's Sanity packages for Studio v7, or lists the commands to run on a dry
 * run, when the package manager can't tell, or when there's nothing it can do itself. Returns
 * notes on packages it held back or couldn't update, for the report.
 */
/** `@sanity/vision` from `@sanity/vision@^7`. */
const nameOf = (target: string) => target.slice(0, target.lastIndexOf('@'))

export async function upgradePackages(
  required: string[],
  {
    dry,
    output,
    pinned = pinnedVersions(),
    rootIcons = [],
    workDir,
  }: {
    dry: boolean
    output: Output
    pinned?: Readonly<Record<string, string>>
    rootIcons?: RootIcons[]
    workDir: string
  },
): Promise<string[]> {
  const {catalogs, inCatalog, manifest} = await readManifest(workDir)
  // The transform only imports icon paths when the version the project declares has them
  const missing = declaresIcons(manifest) ? required.filter((name) => name !== ICONS) : required
  const checked = await checkPeers(planPackages(manifest, missing, pinned, inCatalog), manifest, {
    pinned,
    required: missing,
    workDir,
  })
  const {plan} = checked
  // The catalog first: the packages installed next may need what it upgrades, `sanity` above all
  const catalog = await upgradeCatalog(plan.catalog, {catalogs, dry, inCatalog, manifest, workDir})
  const notes = [
    ...(await keptPackageNotes(manifest, missing, rootIcons, workDir)),
    ...(plan.keptSources ?? []).map((name) => {
      const unresolved = SECTIONS.some((section) =>
        manifest[section]?.[name]?.startsWith('catalog:'),
      )
      if (!unresolved) {
        return `Kept the declared source for \`${name}\`. Check that it supports Studio v7.`
      }
      const range = pinned[name]
      const expected = range === undefined ? '' : ` (expected \`${name}@${range}\`)`
      return `Could not resolve the catalog source for \`${name}\`. Confirm the source and update the catalog manually to a Studio v7-compatible version${expected}.`
    }),
    ...(plan.inBoth ?? []).map(
      ({devCatalog, devSpecifier, name}) =>
        `\`${name}\` is listed in both \`dependencies\` and \`devDependencies\`. The codemod upgraded the \`dependencies\` entry and left \`devDependencies\`, which still asks for \`${devSpecifier}\`${devCatalog ? ` from the \`${devCatalog}\` catalog` : ''}: remove it from \`devDependencies\`.`,
    ),
    ...catalog.notes,
    ...checked.held,
    ...(await localPackagesToUpdate(manifest, pinned, workDir)),
  ]
  try {
    const workspaceCatalogs = catalog.changed ? await readCatalogs(workDir) : catalogs
    notes.push(...(await workspaceStudioNotes(workDir, pinned.sanity ?? '^7', workspaceCatalogs)))
  } catch (error) {
    debug('Could not check sibling workspaces for older Studio versions: %o', error)
  }
  const checkInstall = async () =>
    dry ? notes : [...notes, ...(await installedStudioNotes(workDir))]
  if (plan.prod.length === 0 && plan.dev.length === 0 && !catalog.changed) return checkInstall()

  const {chosen} = await getPackageManagerChoice(workDir, {interactive: false})
  const workspaceRoot = chosen === 'pnpm' && (await isPnpmWorkspaceRoot(workDir))
  const groups = [
    {dev: false, packages: plan.prod},
    {dev: true, packages: plan.dev},
  ].filter(({packages}) => packages.length > 0)

  if (dry || chosen === 'manual') {
    for (const {dev, packages} of groups) {
      output.log(`Run \`${getAddCommand(chosen, packages, {dev, workspaceRoot})}\``)
    }
    if (groups.length === 0 && catalog.changed) {
      notes.push(`Run \`${getInstallCommand(chosen)}\` to install the catalog's new versions.`)
    }
    return notes
  }

  // Adding packages installs the catalog's new versions too, so install only when nothing's added
  if (groups.length === 0) {
    await installDeclaredPackages(workDir, chosen, {output, workDir})
    return checkInstall()
  }

  for (const {dev, packages} of groups) {
    await installNewPackages(
      {dev, packageManager: chosen, packages, ...(workspaceRoot ? {workspaceRoot} : {})},
      {output, workDir},
    )
  }
  return checkInstall()
}

/**
 * The packages the project declares that the upgrade takes to their `latest` version, after the
 * peer check holds some back, with what the project declares for each. Pinned packages, released
 * with `sanity`, aren't among them.
 */
export async function packagesGoingToLatest(
  workDir: string,
): Promise<{name: string; specifier: string}[]> {
  const {inCatalog, manifest} = await readManifest(workDir)
  const {plan} = await checkPeers(
    planPackages(manifest, [], pinnedVersions(), inCatalog),
    manifest,
    {
      pinned: pinnedVersions(),
      required: [],
      workDir,
    },
  )
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  return [...plan.prod, ...plan.dev, ...plan.catalog]
    .filter((spec) => spec.endsWith('@latest'))
    .map((spec) => spec.slice(0, -'@latest'.length))
    .map((name) => ({name, specifier: registrySelector(name, declared[name] ?? '') ?? ''}))
}
