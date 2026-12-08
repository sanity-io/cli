import {readFileSync} from 'node:fs'
import {access, readFile, realpath} from 'node:fs/promises'
import path from 'node:path'

import {getLocalPackageVersion, type Output} from '@sanity/cli-core'
import {intersects, minVersion, satisfies, validRange} from 'semver'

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
import {projectPath} from './findings.js'
import {PRERELEASE_TAG, withPrerelease} from './prerelease.js'
import {latestVersion} from './registry.js'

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

/** Specifiers that point somewhere a package manager can't upgrade from a registry. */
const LOCAL_SPECIFIER = /^(?:workspace|file|link|portal|git\+?[a-z]*|https?):/

interface Manifest {
  dependencies?: Record<string, string>
  devDependencies?: Record<string, string>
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
}

type Section = 'dependencies' | 'devDependencies'

/** Which catalog each `catalog:` dependency comes from, by section and name. */
export type CatalogUses = ReadonlyMap<string, string>

const useKey = (section: Section, name: string) => `${section}\0${name}`

/** The catalog a dependency in `section` comes from, if it comes from one. */
function catalogOf(uses: CatalogUses, section: Section, name: string): string | undefined {
  return uses.get(useKey(section, name))
}

/**
 * Packages a project's own components use directly, kept at the version the project declares:
 * Studio v7 doesn't need them upgraded, and a new major can break those components.
 */
const KEPT_PACKAGES: readonly string[] = ['@sanity/icons', '@sanity/ui']

/** Whether Studio v7 upgrades `name`: the `@sanity` scope and anything with `sanity` in its name. */
function isSanityPackage(name: string): boolean {
  return name.startsWith('@sanity/') || name.includes('sanity')
}

/**
 * Plans the upgrade: pinned packages the project declares to their pinned range, every other
 * Sanity package to its latest version, and `required` packages (the scheduled publishing plugin, the packages moved
 * exports now come from) added to `dependencies` when the project doesn't have them.
 */
export function planPackages(
  manifest: Manifest,
  required: string[],
  pinned: Readonly<Record<string, string>> = pinnedVersions(),
  inCatalog: CatalogUses = new Map(),
): PackagePlan {
  const plan: PackagePlan = {catalog: [], dev: [], prod: []}
  const inBoth: NonNullable<PackagePlan['inBoth']> = []
  const target = (name: string) => `${name}@${pinned[name] ?? 'latest'}`
  const catalogFor = (section: Section, name: string, specifier: string) =>
    catalogOf(inCatalog, section, name) ??
    (specifier.startsWith('catalog:') ? specifier.slice('catalog:'.length) || 'default' : undefined)
  // Each catalog entry once, however many sections use it
  const plannedEntries = new Set<string>()

  for (const [group, section, dependencies] of [
    ['prod', 'dependencies', manifest.dependencies],
    ['dev', 'devDependencies', manifest.devDependencies],
  ] as const) {
    for (const [name, specifier] of Object.entries(dependencies ?? {})) {
      const pin = pinned[name]
      const upgraded = isSanityPackage(name) || pin !== undefined
      if (!upgraded || LOCAL_SPECIFIER.test(specifier) || KEPT_PACKAGES.includes(name)) continue
      const catalog = catalogFor(section, name, specifier)
      const prodSpecifier = manifest.dependencies?.[name]
      if (section === 'devDependencies' && prodSpecifier !== undefined) {
        // The same catalog entry needs no second update; anything else would conflict
        const prodCatalog = catalogFor('dependencies', name, prodSpecifier)
        const sameEntry = catalog !== undefined && catalog === prodCatalog
        if (!sameEntry && (pin === undefined || !meets(specifier, pin))) {
          inBoth.push({devSpecifier: specifier, name, ...(catalog ? {devCatalog: catalog} : {})})
        }
        continue
      }
      if (pin !== undefined && meets(specifier, pin)) continue
      if (catalog === undefined) {
        plan[group].push(target(name))
      } else if (!plannedEntries.has(`${catalog}\0${name}`)) {
        plannedEntries.add(`${catalog}\0${name}`)
        plan.catalog.push(target(name))
      }
    }
  }
  if (inBoth.length > 0) plan.inBoth = inBoth

  const declared = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ])
  for (const name of required) {
    if (!declared.has(name)) plan.prod.push(target(name))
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
  const resolve = (section: Section, dependencies: Record<string, string> | undefined) =>
    dependencies &&
    Object.fromEntries(
      Object.entries(dependencies).map(([name, specifier]) => {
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
      dependencies: resolve('dependencies', manifest.dependencies),
      devDependencies: resolve('devDependencies', manifest.devDependencies),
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

/**
 * Notes on the kept packages the project declares: the version it stays on, and whether the
 * migrated code now imports from it, in which case that version has to have what it imports.
 */
async function keptPackageNotes(
  manifest: Manifest,
  required: string[],
  workDir: string,
): Promise<string[]> {
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  const notes: string[] = []
  for (const name of KEPT_PACKAGES) {
    const specifier = declared[name]
    if (specifier === undefined) continue
    const installed = await getLocalPackageVersion(name, workDir)
    notes.push(
      `Kept \`${name}\` at the version this project uses (${installed ?? specifier}): the codemod doesn't upgrade it, since Studio v7 doesn't need it and a new major can break your own components. Upgrade it separately when they're ready.${
        required.includes(name)
          ? ` The migrated code now imports from \`${name}\`, so check that this version has what it imports.`
          : ''
      }`,
    )
  }
  return notes
}

/** Whether a peer range admits a version in `range`, prereleases included. */
function admits(peer: string, range: string): boolean {
  if (!validRange(peer) || !validRange(range)) return true
  return intersects(peer, range, {includePrerelease: true})
}

/**
 * Holds back a package going to `latest` whose latest version doesn't fit the studio: a peer
 * range that excludes what the studio will have (the pinned range, or the version it declares).
 * Packages released with `sanity` are pinned, and skip the check. Returns the plan without them,
 * and why each was held back.
 */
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
  const held = new Map<string, string>()
  // The rewritten code imports the required packages, so they go in whatever their peers say
  const latest = [...plan.prod, ...plan.dev, ...plan.catalog].filter(
    (spec) => spec.endsWith('@latest') && !required.includes(spec.slice(0, -'@latest'.length)),
  )

  await Promise.all(
    latest.map(async (spec) => {
      const name = spec.slice(0, -'@latest'.length)
      if (name === LEGACY_PRESENTATION) {
        held.set(
          spec,
          `\`${name}\` isn't needed on Studio v7, which includes Presentation: remove it, and import \`presentationTool\` from \`sanity/presentation\`.`,
        )
        return
      }
      let peers: string[]
      try {
        peers = await getPeerDependencies(spec, workDir)
      } catch {
        held.set(
          spec,
          `Kept \`${name}\` as it is: its latest version's peer dependencies couldn't be looked up.`,
        )
        return
      }
      const conflicts = peers.flatMap((peer) => {
        const at = peer.lastIndexOf('@')
        const peerName = peer.slice(0, at)
        const range = pinned[peerName] ?? declared[peerName]
        return range && !admits(peer.slice(at + 1), range)
          ? [`${peerName}@${peer.slice(at + 1)}`]
          : []
      })
      if (conflicts.length > 0) {
        held.set(
          spec,
          `Kept \`${name}\` as it is: its latest version needs ${conflicts.map((conflict) => `\`${conflict}\``).join(', ')}, which doesn't fit this studio. Upgrade it when you upgrade those.`,
        )
      }
    }),
  )

  const keep = (specs: string[]) => specs.filter((spec) => !held.has(spec))
  return {
    held: [...held.values()],
    plan: {...plan, catalog: keep(plan.catalog), dev: keep(plan.dev), prod: keep(plan.prod)},
  }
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

/**
 * The pins with the v7 prerelease in place of `^7` for the packages this upgrade installs, since
 * `^7` matches nothing until v7 is released. Keeps `^7` if the prerelease can't be resolved.
 */
async function prereleasePins(
  manifest: Manifest,
  required: string[],
  pinned: Readonly<Record<string, string>>,
  output: Output,
  inCatalog: CatalogUses,
): Promise<Readonly<Record<string, string>>> {
  const {catalog, dev, prod} = planPackages(manifest, required, pinned, inCatalog)
  const installing = [...prod, ...dev, ...catalog].map((target) => nameOf(target))
  try {
    const withPre = await withPrerelease(pinned, installing)
    const changed = installing.find((name) => withPre[name] !== pinned[name])
    const version = changed && withPre[changed]
    if (version) {
      output.log(
        `Studio v7 isn't released yet, so this installs its ${PRERELEASE_TAG} prerelease, ${version}.`,
      )
    }
    return withPre
  } catch (error) {
    output.warn(
      `Could not look up the Studio v7 prerelease (${error instanceof Error ? error.message : String(error)}). Installing ^7, which fails until v7 is released.`,
    )
    return pinned
  }
}

export async function upgradePackages(
  required: string[],
  {
    dry,
    output,
    pinned = pinnedVersions(),
    workDir,
  }: {dry: boolean; output: Output; pinned?: Readonly<Record<string, string>>; workDir: string},
): Promise<string[]> {
  const {catalogs, inCatalog, manifest} = await readManifest(workDir)
  const pins = await prereleasePins(manifest, required, pinned, output, inCatalog)
  const checked = await checkPeers(planPackages(manifest, required, pins, inCatalog), manifest, {
    pinned: pins,
    required,
    workDir,
  })
  const {plan} = checked
  // The catalog first: the packages installed next may need what it upgrades, `sanity` above all
  const catalog = await upgradeCatalog(plan.catalog, {catalogs, dry, inCatalog, manifest, workDir})
  const notes = [
    ...(await keptPackageNotes(manifest, required, workDir)),
    ...(plan.inBoth ?? []).map(
      ({devCatalog, devSpecifier, name}) =>
        `\`${name}\` is listed in both \`dependencies\` and \`devDependencies\`. The codemod upgraded the \`dependencies\` entry and left \`devDependencies\`, which still asks for \`${devSpecifier}\`${devCatalog ? ` from the \`${devCatalog}\` catalog` : ''}: remove it from \`devDependencies\`.`,
    ),
    ...catalog.notes,
    ...checked.held,
    ...(await localPackagesToUpdate(manifest, pins, workDir)),
  ]
  if (plan.prod.length === 0 && plan.dev.length === 0 && !catalog.changed) return notes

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
    return notes
  }

  for (const {dev, packages} of groups) {
    await installNewPackages(
      {dev, packageManager: chosen, packages, ...(workspaceRoot ? {workspaceRoot} : {})},
      {output, workDir},
    )
  }
  return notes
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
    .map((name) => ({name, specifier: declared[name] ?? ''}))
}
