// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type API, type FileInfo, type Options} from 'jscodeshift'

import {configFileOf} from './studioV7/config'
import {runConfigMigrations} from './studioV7/configMigrations/index'
// jscodeshift loads transforms through `@babel/register` as CommonJS, which resolves extensionless
// paths to `.ts` and `.json` files but not `.js` paths to `.ts` files
import data from './studioV7/data.generated.json'
import {readsRootIcons, withIconNotes, withIconPaths} from './studioV7/icons'
import {dropNowUnused, indexExports, rewriteImports} from './studioV7/imports'
import {printLikeSource} from './studioV7/print'
import {writeFindings} from './studioV7/report'
import {type Finding, type StudioV7Data} from './studioV7/types'

const index = indexExports(data as StudioV7Data)

export function migrate(
  file: FileInfo,
  api: API,
  options: Options,
  exportIndex = index,
): string | undefined {
  // Escapes can hide the name of a Sanity import from a plain text check.
  if (
    !configFileOf(file.path) &&
    !file.source.includes('sanity') &&
    !file.source.includes('\\') &&
    ![...exportIndex.sources, ...exportIndex.removedEntries].some((source) =>
      file.source.includes(source),
    )
  ) {
    return undefined
  }

  // The tsx parser reads `<T>value` in a .ts file as JSX
  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx')
  const root = j(file.source)

  // Set by `prepare`: icons only have paths of their own from version 4.1.0 of `@sanity/icons`
  const iconPaths = options.icons === 'paths'
  const imports = withIconNotes(
    rewriteImports(
      j,
      root,
      file.path,
      iconPaths ? withIconPaths(exportIndex, file.source) : exportIndex,
    ),
  )
  const config = runConfigMigrations(j, root, file.path, options)
  // A config migration can take the last use of a removed export, such as `createAuthStore`
  const findings: Finding[] = [...dropNowUnused(j, root, imports), ...config]
  if (!iconPaths && readsRootIcons(j, file)) findings.push({file: file.path, type: 'root-icons'})
  writeFindings(options.reportPath, findings)

  const changed = findings.some(
    (finding) =>
      finding.type === 'moved' ||
      finding.type === 'removed-unused' ||
      finding.type === 'replaced' ||
      (finding.type === 'config' && finding.action === 'applied'),
  )
  if (!changed) return undefined

  return printLikeSource(root, file.source)
}

export default function studioV7(file: FileInfo, api: API, options: Options): string | undefined {
  return migrate(file, api, options)
}
