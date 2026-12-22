import path from 'node:path'

import {getLocalPackageDir, readPackageJson} from '@sanity/cli-core/package-manager'
import browserslist from 'browserslist'
import {major} from 'semver'

/**
 * Vite `build.target` for the `baseline …` query in the `browserslist` of the studio's installed
 * `sanity` package. Only Studio v7 and later build for their own baseline: `undefined` for older
 * `sanity` versions or without such a query, leaving Vite's default target in place.
 *
 * @internal
 */
export async function getStudioBrowserTarget(cwd: string): Promise<string[] | undefined> {
  try {
    const {browserslist: field, version} = await readPackageJson(
      path.join(getLocalPackageDir('sanity', cwd), 'package.json'),
    )
    const baseline = [field]
      .flat()
      .find((query): query is string => typeof query === 'string' && query.startsWith('baseline '))
    return major(version) >= 7 && baseline ? viteBuildTarget(baseline) : undefined
  } catch {
    return undefined
  }
}

// Vite rejects the `baseline` query itself ("Invalid target"), so this resolves it to the oldest
// version of each browser, e.g. `chrome158`
function viteBuildTarget(baseline: string): string[] {
  const oldest = new Map<string, string>()
  for (const [name, version] of browserslist(baseline).map((entry) => entry.split(' '))) {
    const engine = name === 'ios_saf' ? 'ios' : name
    if (['chrome', 'edge', 'firefox', 'ios', 'safari'].includes(engine)) {
      oldest.set(engine, version.split('-')[0])
    }
  }
  return [...oldest].map(([engine, version]) => `${engine}${version}`)
}
