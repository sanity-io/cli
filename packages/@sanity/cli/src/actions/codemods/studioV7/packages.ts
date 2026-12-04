import {readFileSync} from 'node:fs'
import {access, readFile, realpath} from 'node:fs/promises'
import path from 'node:path'

import {type Output} from '@sanity/cli-core'
import {intersects, minVersion, satisfies, validRange} from 'semver'

import {type StudioV7Data} from '../../../../codemods/studioV7/types.js'
import {getPeerDependencies} from '../../../util/packageManager/getPeerDependencies.js'
import {getAddCommand, installNewPackages} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
import {projectPath} from './findings.js'
import {PRERELEASE_TAG, withPrerelease} from './prerelease.js'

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
}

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
): PackagePlan {
  const plan: PackagePlan = {catalog: [], dev: [], prod: []}
  const target = (name: string) => `${name}@${pinned[name] ?? 'latest'}`

  for (const [group, dependencies] of [
    ['prod', manifest.dependencies],
    ['dev', manifest.devDependencies],
  ] as const) {
    for (const [name, specifier] of Object.entries(dependencies ?? {})) {
      const pin = pinned[name]
      const upgraded = isSanityPackage(name) || pin !== undefined
      if (!upgraded || LOCAL_SPECIFIER.test(specifier)) continue
      if (pin !== undefined && meets(specifier, pin)) continue
      if (specifier.startsWith('catalog:')) plan.catalog.push(target(name))
      else plan[group].push(target(name))
    }
  }

  const declared = new Set([
    ...Object.keys(manifest.dependencies ?? {}),
    ...Object.keys(manifest.devDependencies ?? {}),
  ])
  for (const name of required) {
    if (!declared.has(name)) plan.prod.push(target(name))
  }

  return plan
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
    plan: {catalog: keep(plan.catalog), dev: keep(plan.dev), prod: keep(plan.prod)},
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
): Promise<Readonly<Record<string, string>>> {
  const {catalog, dev, prod} = planPackages(manifest, required, pinned)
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
  const manifest: Manifest = JSON.parse(await readFile(path.join(workDir, 'package.json'), 'utf8'))
  const pins = await prereleasePins(manifest, required, pinned, output)
  const checked = await checkPeers(planPackages(manifest, required, pins), manifest, {
    pinned: pins,
    required,
    workDir,
  })
  const notes = [...checked.held, ...(await localPackagesToUpdate(manifest, pins, workDir))]
  const {plan} = checked

  if (plan.catalog.length > 0) {
    output.log(
      `Update these in your package manager's catalog, then run its install command: ${plan.catalog.join(', ')}`,
    )
  }
  if (plan.prod.length === 0 && plan.dev.length === 0) return notes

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
  const manifest: Manifest = JSON.parse(await readFile(path.join(workDir, 'package.json'), 'utf8'))
  const {plan} = await checkPeers(planPackages(manifest, []), manifest, {
    pinned: pinnedVersions(),
    required: [],
    workDir,
  })
  const declared = {...manifest.devDependencies, ...manifest.dependencies}
  return [...plan.prod, ...plan.dev, ...plan.catalog]
    .filter((spec) => spec.endsWith('@latest'))
    .map((spec) => spec.slice(0, -'@latest'.length))
    .map((name) => ({name, specifier: declared[name] ?? ''}))
}
