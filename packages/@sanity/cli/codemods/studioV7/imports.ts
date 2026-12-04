// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import {
  type ASTPath,
  type Collection,
  type ExportNamedDeclaration,
  type ImportDeclaration,
  type JSCodeshift,
} from 'jscodeshift'

import {type Finding, type MovedExport, type RemovedExport, type StudioV7Data} from './types'

export interface ExportIndex {
  moved: Map<string, MovedExport>
  removed: Map<string, RemovedExport>
  /** Every v6 import path the data mentions. */
  sources: Set<string>
}

const key = (from: string, name: string) => `${from}\0${name}`

export function indexExports(data: StudioV7Data): ExportIndex {
  return {
    moved: new Map(data.moved.map((entry) => [key(entry.from, entry.name), entry])),
    removed: new Map(data.removed.map((entry) => [key(entry.from, entry.name), entry])),
    sources: new Set([...data.moved, ...data.removed].map((entry) => entry.from)),
  }
}

/** A specifier to add to the import (or re-export) of `to`, with the declaration it came from. */
interface Addition {
  anchor: ASTPath<ExportNamedDeclaration | ImportDeclaration>
  /** For an import, the v7 name and the local binding. For a re-export, the v7 name and the exported name. */
  names: {inner: string; outer: string}[]
  to: string
  typeOnly: boolean
}

/** The name of an identifier, or the value of a string literal (`import {'a-b' as ab}`). */
function nameOf(node: unknown): string | undefined {
  if (!node || typeof node !== 'object') return undefined
  if ('name' in node && typeof node.name === 'string') return node.name
  if ('value' in node && typeof node.value === 'string') return node.value
  return undefined
}

/**
 * Whether the identifier at `path` reads a binding, rather than naming a property, a key or the
 * import itself. Anything unclear counts as a read, so a removed export is never dropped in use.
 */
function isReference(j: JSCodeshift, path: ASTPath): boolean {
  const node = path.node
  const parent = path.parent?.node
  if (!parent) return true
  // ast-types makes `JSXIdentifier` a kind of `Identifier`
  if (j.JSXIdentifier.check(node)) return isJsxReference(j, path)

  if (
    j.ImportSpecifier.check(parent) ||
    j.ImportDefaultSpecifier.check(parent) ||
    j.ImportNamespaceSpecifier.check(parent)
  ) {
    return false
  }
  if (
    (j.MemberExpression.check(parent) || j.OptionalMemberExpression.check(parent)) &&
    parent.property === node
  ) {
    return Boolean(parent.computed)
  }
  if (j.TSQualifiedName.check(parent)) return parent.left === node
  if (j.ExportSpecifier.check(parent)) return parent.local === node
  if (
    j.LabeledStatement.check(parent) ||
    j.BreakStatement.check(parent) ||
    j.ContinueStatement.check(parent)
  ) {
    return false
  }
  if ('key' in parent && parent.key === node) {
    // `{name}` is both the key and a read of `name`
    return (
      Boolean('computed' in parent && parent.computed) ||
      Boolean('shorthand' in parent && parent.shorthand)
    )
  }
  if (j.TSEnumMember.check(parent)) return parent.id !== node

  return true
}

function isJsxReference(j: JSCodeshift, path: ASTPath): boolean {
  const parent = path.parent?.node
  if (j.JSXAttribute.check(parent)) return false
  if (j.JSXMemberExpression.check(parent)) return parent.object === path.node
  if (j.JSXNamespacedName.check(parent)) return false

  return true
}

/** The parsers set `import {type X}` on the specifier, which ast-types doesn't declare. */
function inlineImportKind(specifier: object): unknown {
  return 'importKind' in specifier ? specifier.importKind : undefined
}

export function isReferenced(j: JSCodeshift, root: Collection, name: string): boolean {
  return root.find(j.Identifier, {name}).some((path) => isReference(j, path))
}

function removeStatement(
  j: JSCodeshift,
  root: Collection,
  path: ASTPath<ExportNamedDeclaration | ImportDeclaration>,
) {
  // The parser attaches a file's header comment to its first statement
  const leading = (path.node.comments ?? []).filter((comment) => comment.leading)
  if (leading.length > 0) {
    const body = root.find(j.Program).nodes()[0]?.body ?? []
    const next = body[body.indexOf(path.node) + 1]
    if (next) next.comments = [...leading, ...(next.comments ?? [])]
  }
  path.prune()
}

function addImports(j: JSCodeshift, root: Collection, additions: Addition[]) {
  for (const {anchor, names, to, typeOnly} of additions) {
    const existing = root
      .find(j.ImportDeclaration, {source: {value: to}})
      .filter(
        (path) =>
          (path.node.importKind === 'type') === typeOnly &&
          !path.node.specifiers?.some((specifier) => j.ImportNamespaceSpecifier.check(specifier)),
      )
      .paths()[0]
    const specifiers = existing?.node.specifiers ?? []
    const missing = names.filter(
      ({inner, outer}) =>
        !specifiers.some(
          (specifier) =>
            j.ImportSpecifier.check(specifier) &&
            nameOf(specifier.imported) === inner &&
            (nameOf(specifier.local) ?? inner) === outer,
        ),
    )
    const created = missing.map(({inner, outer}) =>
      j.importSpecifier(j.identifier(inner), inner === outer ? null : j.identifier(outer)),
    )

    if (existing) {
      existing.node.specifiers = [...specifiers, ...created]
    } else if (created.length > 0) {
      anchor.insertAfter(
        j.importDeclaration(created, j.stringLiteral(to), typeOnly ? 'type' : 'value'),
      )
    }
  }
}

function addReexports(j: JSCodeshift, additions: Addition[]) {
  for (const {anchor, names, to, typeOnly} of additions) {
    const specifiers = names.map(({inner, outer}) =>
      j.exportSpecifier.from({exported: j.identifier(outer), local: j.identifier(inner)}),
    )
    const declaration = j.exportNamedDeclaration(null, specifiers, j.stringLiteral(to))
    declaration.exportKind = typeOnly ? 'type' : 'value'
    anchor.insertAfter(declaration)
  }
}

function collect(
  additions: Map<string, Addition>,
  addition: Omit<Addition, 'names'>,
  names: Addition['names'][number],
) {
  const id = `${addition.to}\0${addition.typeOnly}`
  const entry = additions.get(id) ?? {...addition, names: []}
  entry.names.push(names)
  additions.set(id, entry)
}

/**
 * Rewrites the imports and re-exports of exports v7 moves, and drops the imports of exports v7
 * removes that the file doesn't use. Returns what it did and what it left for the user.
 */
export function rewriteImports(
  j: JSCodeshift,
  root: Collection,
  file: string,
  index: ExportIndex,
): Finding[] {
  const findings: Finding[] = []
  const importAdditions = new Map<string, Addition>()
  const reexportAdditions = new Map<string, Addition>()
  const emptied: ASTPath<ExportNamedDeclaration | ImportDeclaration>[] = []

  for (const path of root.find(j.ImportDeclaration).paths()) {
    const declaration = path.node
    const from = nameOf(declaration.source)
    const specifiers = declaration.specifiers ?? []
    if (!from || !index.sources.has(from) || specifiers.length === 0) continue

    const kept = specifiers.filter((specifier) => {
      if (!j.ImportSpecifier.check(specifier)) return true
      const name = nameOf(specifier.imported)
      if (!name) return true
      const local = nameOf(specifier.local) ?? name
      const line = specifier.loc?.start.line ?? declaration.loc?.start.line ?? 0

      const moved = index.moved.get(key(from, name))
      if (moved) {
        const typeOnly = declaration.importKind === 'type' || inlineImportKind(specifier) === 'type'
        collect(
          importAdditions,
          {anchor: path, to: moved.to, typeOnly},
          {inner: moved.toName ?? name, outer: local},
        )
        findings.push({
          file,
          from,
          internal: moved.internal,
          line,
          name,
          note: moved.note,
          to: moved.to,
          type: 'moved',
          ...(moved.toName ? {toName: moved.toName} : {}),
        })
        return false
      }

      const removed = index.removed.get(key(from, name))
      if (!removed) return true
      if (!isReferenced(j, root, local)) {
        findings.push({file, from, line, name, type: 'removed-unused'})
        return false
      }
      findings.push({
        file,
        from,
        line,
        name,
        note: removed.note,
        type: 'removed-in-use',
        ...(removed.pr ? {pr: removed.pr} : {}),
      })
      return true
    })

    if (kept.length === specifiers.length) continue
    declaration.specifiers = kept
    if (kept.length === 0) emptied.push(path)
  }

  for (const path of root.find(j.ExportNamedDeclaration).paths()) {
    const declaration = path.node
    const from = nameOf(declaration.source)
    const specifiers = declaration.specifiers ?? []
    if (!from || !index.sources.has(from) || specifiers.length === 0) continue

    const kept = specifiers.filter((specifier) => {
      if (!j.ExportSpecifier.check(specifier)) return true
      const name = nameOf(specifier.local)
      if (!name) return true
      const exported = nameOf(specifier.exported) ?? name
      const line = specifier.loc?.start.line ?? declaration.loc?.start.line ?? 0

      const moved = index.moved.get(key(from, name))
      if (moved) {
        collect(
          reexportAdditions,
          {anchor: path, to: moved.to, typeOnly: declaration.exportKind === 'type'},
          {inner: moved.toName ?? name, outer: exported},
        )
        findings.push({
          file,
          from,
          internal: moved.internal,
          line,
          name,
          note: moved.note,
          to: moved.to,
          type: 'moved',
          ...(moved.toName ? {toName: moved.toName} : {}),
        })
        return false
      }

      // A re-export is a use: whoever imports it from this file needs a replacement
      const removed = index.removed.get(key(from, name))
      if (removed) {
        findings.push({
          file,
          from,
          line,
          name,
          note: removed.note,
          type: 'removed-in-use',
          ...(removed.pr ? {pr: removed.pr} : {}),
        })
      }
      return true
    })

    if (kept.length === specifiers.length) continue
    declaration.specifiers = kept
    if (kept.length === 0) emptied.push(path)
  }

  addImports(j, root, [...importAdditions.values()])
  addReexports(j, [...reexportAdditions.values()])
  for (const path of emptied) removeStatement(j, root, path)

  return findings
}
