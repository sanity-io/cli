import {getLocalPackageVersion, subdebug} from '@sanity/cli-core'
import {getLatestVersion} from 'get-latest-version'
import {major, minor, minVersion, valid} from 'semver'

import {packagesGoingToLatest} from './packages.js'

const debug = subdebug('codemod:studio-v7:major-upgrades')

/** The answer that lets the upgrade cross a major version: package names, or `all`. */
export const MAJOR_UPGRADES_OPTION = 'major-upgrades'

/** How long one registry lookup may take before the package counts as unchecked. */
const LOOKUP_TIMEOUT_MS = 30_000

/** A package the upgrade would take across a breaking version. */
export interface MajorUpgrade {
  /** The version installed, or the lowest the project's range allows when it isn't installed. */
  from: string
  name: string
  to: string
  /** The package's page on npm, which links its repository and changelog. */
  url: string
}

export interface MajorUpgradesResult {
  packages: MajorUpgrade[]
  /** Packages whose latest version couldn't be looked up, so they weren't checked. */
  unchecked: string[]
}

/**
 * Whether going from `from` to `to` can break: a new major, or, below 1.0.0, a new minor, which
 * semver treats as breaking there too.
 */
export function isBreaking(from: string, to: string): boolean {
  if (!valid(from) || !valid(to)) return false
  if (major(to) !== major(from)) return major(to) > major(from)
  return major(from) === 0 && minor(to) > minor(from)
}

/**
 * The packages the upgrade would take to their latest version across a breaking version, such as
 * `@sanity/context` 2 to 3. Studio v7 compatibility is the reason for the upgrade, but such a
 * release can change more than that, so the user updates these first, one at a time.
 */
export async function findMajorUpgrades(workDir: string): Promise<MajorUpgradesResult> {
  const going = await packagesGoingToLatest(workDir)
  const unchecked: string[] = []
  const found = await Promise.all(
    going.map(async ({name, specifier}): Promise<MajorUpgrade[]> => {
      const installed = await getLocalPackageVersion(name, workDir)
      const from = installed ?? lowestOf(specifier)
      let to: string | undefined
      let timer: ReturnType<typeof setTimeout> | undefined
      try {
        to = await Promise.race([
          getLatestVersion(name),
          // An empty version on timeout, which counts as not found
          new Promise<string>((resolve) => {
            timer = setTimeout(() => resolve(''), LOOKUP_TIMEOUT_MS)
          }),
        ])
      } catch (error) {
        debug('Could not look up the latest version of %s: %s', name, error)
      } finally {
        clearTimeout(timer)
      }
      if (!to) {
        unchecked.push(name)
        return []
      }
      return from && isBreaking(from, to)
        ? [{from, name, to, url: `https://www.npmjs.com/package/${name}`}]
        : []
    }),
  )
  return {
    packages: found.flat().toSorted((a, b) => a.name.localeCompare(b.name)),
    unchecked: unchecked.toSorted(),
  }
}

function lowestOf(specifier: string): string | undefined {
  try {
    return minVersion(specifier)?.version
  } catch {
    return undefined
  }
}

/** For the report: a package the user chose to upgrade across a major version without checking it. */
export function untriedUpgradeNote({from, name, to, url}: MajorUpgrade, installed = true): string {
  return installed
    ? `Upgraded \`${name}\` from ${from} to ${to}, a major version, without going through its changelog. Test what uses it, and check its changes at ${url}.`
    : `Didn't upgrade \`${name}\` from ${from} to ${to}: the install failed. Once it succeeds, test what uses it: it's a major version you chose not to review first (${url}).`
}

/**
 * The packages the `major-upgrades` answer doesn't let the upgrade take across a major version:
 * the user hasn't said they're ready for them.
 */
export function unaccepted(packages: MajorUpgrade[], answer: string | undefined): MajorUpgrade[] {
  const accepted = new Set(
    (answer ?? '')
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean),
  )
  return accepted.has('all') ? [] : packages.filter(({name}) => !accepted.has(name))
}

/** The packages, with their versions and npm pages, under what upgrading them means. */
export function majorUpgradesList(packages: MajorUpgrade[]): string {
  const one = packages.length === 1
  return [
    `Upgrading ${one ? 'this package' : 'these packages'} to ${one ? 'its' : 'their'} latest version crosses a major version, which can break more than Studio v7 compatibility:`,
    ...packages.map(({from, name, to, url}) => `  ${name} ${from} → ${to} (${url})`),
  ].join('\n')
}

/** What the user reads when the run stops for these, with what to do. */
export function majorUpgradesMessage(packages: MajorUpgrade[]): string {
  const one = packages.length === 1
  return [
    majorUpgradesList(packages),
    `Update ${one ? 'it' : 'each one'} first, following ${one ? 'its' : 'their'} changelog, and install. Then run the codemod again.`,
    `If a new version needs Studio v7, so it can't be installed first, make the changes its changelog describes, then pass --option ${MAJOR_UPGRADES_OPTION}=${packages.map(({name}) => name).join(',')} to let the codemod upgrade it with the rest.`,
  ].join('\n')
}
