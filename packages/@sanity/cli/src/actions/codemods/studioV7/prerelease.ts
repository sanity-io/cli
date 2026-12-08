import {getLatestVersion} from 'get-latest-version'
import {rcompare} from 'semver'

/**
 * Until Studio v7 is released, `^7` matches nothing on npm. The packages released with `sanity`
 * are published as prereleases under this tag instead, so the codemod installs those.
 *
 * Remove this module, and its use in `packages.ts`, once v7 is released: the pinned `^7` ranges
 * then install the release.
 */
export const PRERELEASE_TAG = 'next-major'

/** The range the generator pins every package released with `sanity` to. */
const RELEASE_RANGE = '^7'

/**
 * The one prerelease version every package in `names` was published at. The tags can point at
 * different builds for a while (each package's tag moves when its publish finishes), and builds
 * from different runs fail on each other's peer ranges, so take the newest tagged version that all
 * of them have.
 */
export async function resolvePrerelease(names: string[]): Promise<string> {
  const tagged = await Promise.all(
    names.map((name) => getLatestVersion(name, {range: PRERELEASE_TAG})),
  )
  const candidates = [...new Set(tagged.filter((version): version is string => !!version))]
  for (const candidate of candidates.toSorted(rcompare)) {
    const published = await Promise.all(
      names.map((name) => getLatestVersion(name, {range: candidate})),
    )
    if (published.every((version) => version === candidate)) return candidate
  }
  throw new Error(
    `Could not find one ${PRERELEASE_TAG} version published for all of ${names.join(', ')}.`,
  )
}

/**
 * Replaces the release range in `pinned` with the prerelease, for the packages this project
 * installs. Pins of other packages, such as React's range, stay as they are.
 */
export async function withPrerelease(
  pinned: Readonly<Record<string, string>>,
  installing: string[],
): Promise<Record<string, string>> {
  const names = installing.filter((name) => pinned[name] === RELEASE_RANGE)
  if (names.length === 0) return {...pinned}
  const version = await resolvePrerelease(names)
  return {
    ...pinned,
    ...Object.fromEntries(names.map((name) => [name, version])),
  }
}
