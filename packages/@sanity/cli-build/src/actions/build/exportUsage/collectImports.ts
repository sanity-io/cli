import {parseSync} from 'vite'

/** An identifier imported or re-exported from a `sanity` entry. */
export interface ImportedName {
  /** The import specifier, eg `sanity` or `sanity/structure`. */
  entry: string
  /** The imported name, `default`, or `*` for namespace imports, star re-exports and `import()`. */
  name: string
}

const SANITY_SPECIFIER = /^sanity(\/.*)?$/
const STRING_LITERAL = /^(['"`])([^'"`$]*)\1$/

/**
 * Lists the runtime identifiers a module imports or re-exports from `sanity` and its subpaths.
 * Type-only imports and CommonJS `require()` calls are ignored.
 *
 * @param code - Source code of the module
 * @param id - Module id, used to pick the parser language from its extension
 * @internal
 */
export function collectImports(code: string, id: string): ImportedName[] {
  let module: ReturnType<typeof parseSync>['module']
  try {
    ;({module} = parseSync(stripQuery(id), code))
  } catch {
    return []
  }

  const found: ImportedName[] = []

  for (const {entries, moduleRequest} of module.staticImports) {
    const entry = moduleRequest.value
    if (!SANITY_SPECIFIER.test(entry)) continue
    for (const {importName, isType} of entries) {
      if (isType) continue
      found.push({entry, name: importNameOf(importName)})
    }
  }

  for (const {entries} of module.staticExports) {
    for (const {importName, isType, moduleRequest} of entries) {
      if (isType || !moduleRequest || !SANITY_SPECIFIER.test(moduleRequest.value)) continue
      found.push({entry: moduleRequest.value, name: exportImportNameOf(importName)})
    }
  }

  for (const {moduleRequest} of module.dynamicImports) {
    const entry = STRING_LITERAL.exec(code.slice(moduleRequest.start, moduleRequest.end))?.[2]
    if (entry && SANITY_SPECIFIER.test(entry)) found.push({entry, name: '*'})
  }

  return found
}

type ModuleInfo = ReturnType<typeof parseSync>['module']
type ImportName = ModuleInfo['staticImports'][number]['entries'][number]['importName']
type ExportImportName = ModuleInfo['staticExports'][number]['entries'][number]['importName']

function importNameOf(importName: ImportName): string {
  switch (importName.kind) {
    case 'Default': {
      return 'default'
    }
    case 'Name': {
      return importName.name ?? '*'
    }
    case 'NamespaceObject': {
      return '*'
    }
    default: {
      const unhandled: never = importName.kind
      throw new Error(`Unhandled import kind: ${String(unhandled)}`)
    }
  }
}

function exportImportNameOf(importName: ExportImportName): string {
  switch (importName.kind) {
    case 'All':
    case 'AllButDefault':
    case 'None': {
      return '*'
    }
    case 'Name': {
      return importName.name ?? '*'
    }
    default: {
      const unhandled: never = importName.kind
      throw new Error(`Unhandled export kind: ${String(unhandled)}`)
    }
  }
}

function stripQuery(id: string): string {
  const queryIndex = id.indexOf('?')
  return queryIndex === -1 ? id : id.slice(0, queryIndex)
}
