import {readFileSync} from 'node:fs'
import {readFile} from 'node:fs/promises'
import path from 'node:path'

import {type Output} from '@sanity/cli-core'
import {minVersion, satisfies} from 'semver'

import {type StudioV7Data} from '../../../../codemods/studioV7/types.js'
import {getAddCommand, installNewPackages} from '../../../util/packageManager/installPackages.js'
import {getPackageManagerChoice} from '../../../util/packageManager/packageManagerChoice.js'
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
}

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

/**
 * Upgrades the project's Sanity packages for Studio v7, or lists the commands to run on a dry
 * run, when the package manager can't tell, or when there's nothing it can do itself.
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
): Promise<void> {
  const manifest: Manifest = JSON.parse(await readFile(path.join(workDir, 'package.json'), 'utf8'))
  const plan = planPackages(
    manifest,
    required,
    await prereleasePins(manifest, required, pinned, output),
  )

  if (plan.catalog.length > 0) {
    output.log(
      `Update these in your package manager's catalog, then run its install command: ${plan.catalog.join(', ')}`,
    )
  }
  if (plan.prod.length === 0 && plan.dev.length === 0) return

  const {chosen} = await getPackageManagerChoice(workDir, {interactive: false})
  const groups = [
    {dev: false, packages: plan.prod},
    {dev: true, packages: plan.dev},
  ].filter(({packages}) => packages.length > 0)

  if (dry || chosen === 'manual') {
    for (const {dev, packages} of groups) {
      output.log(`Run \`${getAddCommand(chosen, packages, {dev})}\``)
    }
    return
  }

  for (const {dev, packages} of groups) {
    await installNewPackages({dev, packageManager: chosen, packages}, {output, workDir})
  }
}
