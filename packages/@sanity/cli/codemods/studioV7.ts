// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type API, type FileInfo, type Options} from 'jscodeshift'

// jscodeshift loads transforms through `@babel/register` as CommonJS, which resolves extensionless
// paths to `.ts` and `.json` files but not `.js` paths to `.ts` files
import data from './studioV7/data.generated.json'
import {indexExports, rewriteImports} from './studioV7/imports'
import {writeFindings} from './studioV7/report'
import {type StudioV7Data} from './studioV7/types'

const index = indexExports(data as StudioV7Data)

export function migrate(
  file: FileInfo,
  api: API,
  options: Options,
  exportIndex = index,
): string | undefined {
  // The tsx parser reads `<T>value` in a .ts file as JSX
  const j = api.jscodeshift.withParser(/\.[cm]?ts$/.test(file.path) ? 'ts' : 'tsx')
  const root = j(file.source)

  const findings = rewriteImports(j, root, file.path, exportIndex)
  writeFindings(options.reportPath, findings)

  const changed = findings.some(
    (finding) =>
      finding.type === 'moved' || finding.type === 'removed-unused' || finding.type === 'replaced',
  )
  if (!changed) return undefined

  const quote =
    /\bfrom\s+"/.test(file.source) && !/\bfrom\s+'/.test(file.source) ? 'double' : 'single'
  return root.toSource({quote})
}

export default function studioV7(file: FileInfo, api: API, options: Options): string | undefined {
  return migrate(file, api, options)
}
