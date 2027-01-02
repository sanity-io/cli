// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import {
  type ASTPath,
  type Collection,
  type ExportNamedDeclaration,
  type ImportDeclaration,
  type ImportSpecifier,
  type JSCodeshift,
} from 'jscodeshift'

import {
  type Finding,
  type MovedExport,
  type RemovedExport,
  type StudioV7Data,
  type UnsupportedFinding,
} from './types'

export interface ExportIndex {
  moved: Map<string, MovedExport>
  removed: Map<string, RemovedExport>
  /** Import paths v7 no longer has at all. */
  removedEntries: Set<string>
  /** Every v6 import path the data mentions. */
  sources: Set<string>
}

export const key = (from: string, name: string) => `${from}\0${name}`

export function indexExports(data: StudioV7Data): ExportIndex {
  return {
    moved: new Map(data.moved.map((entry) => [key(entry.from, entry.name), entry])),
    removed: new Map(data.removed.map((entry) => [key(entry.from, entry.name), entry])),
    removedEntries: new Set(data.removedEntries),
    sources: new Set([...data.moved, ...data.removed].map((entry) => entry.from)),
  }
}

/** A specifier to add to the import (or re-export) of `to`, with the declaration it came from. */
interface Addition {
  anchor: ASTPath<ExportNamedDeclaration | ImportDeclaration>
  /**
   * For an import, the v7 name and the local binding. For a re-export, the v7 name and the
   * exported name. `inlineType` marks an `import {type X}` specifier inside a value import.
   */
  names: {inlineType?: boolean; inner: string; outer: string}[]
  to: string
  /** Whether the whole declaration is `import type` (or `export type`). */
  typeOnly: boolean
}

/** The name of an identifier, or the value of a string literal (`import {'a-b' as ab}`). */
function nameOf(node: unknown): string | undefined {
  if (!node || typeof node !== 'object') return undefined
  if ('name' in node && typeof node.name === 'string') return node.name
  if ('value' in node && typeof node.value === 'string') return node.value
  return undefined
}

function lineOf(node: unknown): number {
  if (!node || typeof node !== 'object' || !('loc' in node)) return 0
  const {loc} = node as {loc?: {start: {line: number}} | null}
  return loc?.start.line ?? 0
}

function isShorthandProperty(node: unknown): boolean {
  return Boolean(node && typeof node === 'object' && 'shorthand' in node && node.shorthand)
}

/**
 * Whether the identifier at `path` reads a binding, rather than naming a property, a key or the
 * import itself. Anything unclear counts as a read, so a removed export is never dropped in use.
 */
export function isReference(j: JSCodeshift, path: ASTPath): boolean {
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
    return Boolean('computed' in parent && parent.computed) || isShorthandProperty(parent)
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

/** The same for `export {type X}`. */
function inlineExportKind(specifier: object): unknown {
  return 'exportKind' in specifier ? specifier.exportKind : undefined
}

const IDENTIFIER = /^[$_\p{ID_Start}][$\u200C\u200D\p{ID_Continue}]*$/u

/** An `export {local as exported}` specifier, keeping the `type` modifier it had. */
function exportSpecifier(j: JSCodeshift, local: string, exported: string, inlineType: boolean) {
  const specifier = j.exportSpecifier.from({
    exported: j.identifier(exported),
    local: j.identifier(local),
  })
  // A name that isn't an identifier stays a string (`export {a as 'b-c'}`). The builder only
  // takes an identifier, though the printer handles both
  if (!IDENTIFIER.test(exported)) Object.assign(specifier, {exported: j.stringLiteral(exported)})
  // Without it, a re-exported type becomes a value re-export: TS1205 under `isolatedModules`,
  // and a module that fails to load once a bundler can't tell it was a type
  if (inlineType) Object.assign(specifier, {exportKind: 'type'})
  return specifier
}

export function isReferenced(j: JSCodeshift, root: Collection, name: string): boolean {
  return root.find(j.Identifier, {name}).some((path) => isReference(j, path))
}

/** Whether anything reads `name`, not counting the `const` or `let` that declares it. */
export function isRead(j: JSCodeshift, root: Collection, name: string): boolean {
  return root.find(j.Identifier, {name}).some((path) => {
    const parent = path.parent?.node
    return !(j.VariableDeclarator.check(parent) && parent.id === path.node) && isReference(j, path)
  })
}

/** Whether `name` already exists in the file as anything but an import of `inner` from `to`. */
function isNameTaken(j: JSCodeshift, root: Collection, name: string, to: string): boolean {
  const importedAlready = root
    .find(j.ImportSpecifier, {local: {name}})
    .some((path) => nameOf(path.node.imported) === name && nameOf(path.parent?.node.source) === to)
  // Keys and properties of the same name don't bind it
  return (
    !importedAlready &&
    root
      .find(j.Identifier, {name})
      .some((path) => isReference(j, path) || isImportBinding(j, path.parent?.node))
  )
}

function isImportBinding(j: JSCodeshift, node: unknown): boolean {
  return (
    j.ImportSpecifier.check(node) ||
    j.ImportDefaultSpecifier.check(node) ||
    j.ImportNamespaceSpecifier.check(node)
  )
}

/**
 * Renames every read of the import bound to `from` to `to`. Reads that a nested scope shadows
 * keep their name, and shorthand properties and bare re-exports keep the name they expose.
 */
function renameReferences(
  j: JSCodeshift,
  root: Collection,
  importPath: ASTPath,
  from: string,
  to: string,
) {
  const programScope = importPath.scope
  for (const path of root.find(j.Identifier, {name: from}).paths()) {
    if (path.node.name !== from || !isReference(j, path)) continue
    const declaring = path.scope?.lookup(from)
    if (declaring && declaring !== programScope) continue

    const parent = path.parent?.node
    if (isShorthandProperty(parent) && 'key' in parent && 'value' in parent) {
      parent.shorthand = false
      parent.key = j.identifier(from)
      parent.value = j.identifier(to)
      continue
    }
    if (j.ExportSpecifier.check(parent) && nameOf(parent.exported) === from) {
      // A new node: recast would otherwise patch the one name `{from}` spans for both
      path.parent.replace(exportSpecifier(j, to, from, inlineExportKind(parent) === 'type'))
      continue
    }
    path.node.name = to
  }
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

function dropSpecifier(j: JSCodeshift, root: Collection, path: ASTPath<ImportSpecifier>) {
  const declaration: ASTPath<ImportDeclaration> = path.parent
  declaration.node.specifiers = (declaration.node.specifiers ?? []).filter(
    (specifier) => specifier !== path.node,
  )
  if (declaration.node.specifiers.length === 0) removeStatement(j, root, declaration)
}

function addImports(j: JSCodeshift, root: Collection, additions: Addition[]) {
  for (const {anchor, names, to, typeOnly} of additions) {
    const existing = root
      .find(j.ImportDeclaration, {source: {value: to}})
      .filter(
        (path) =>
          (path.node.importKind === 'type') === typeOnly &&
          !path.node.specifiers?.some(
            (specifier) =>
              j.ImportNamespaceSpecifier.check(specifier) ||
              // `import type A, {B}` is TS1363
              (typeOnly && j.ImportDefaultSpecifier.check(specifier)),
          ),
      )
      .paths()[0]

    // One specifier per binding, inline `type` only when every use of it was a type
    const wanted = new Map<string, {inlineType: boolean; inner: string; outer: string}>()
    for (const {inlineType = false, inner, outer} of names) {
      const id = `${inner}\0${outer}`
      const seen = wanted.get(id)
      wanted.set(id, {inlineType: (seen?.inlineType ?? true) && inlineType, inner, outer})
    }

    const missing = [...wanted.values()].filter(({inlineType, inner, outer}) => {
      const present = root
        .find(j.ImportSpecifier, {local: {name: outer}})
        .filter(
          (path) => nameOf(path.node.imported) === inner && nameOf(path.parent?.node.source) === to,
        )
      if (present.size() === 0) return true
      // A value use can't go through a type-only binding: TS1361, and a `ReferenceError` once
      // the import is erased. `{type X}` loses `type`; `import type {X}` gives way to the value
      // import below
      if (typeOnly || inlineType) return false
      if (present.some((path) => path.parent?.node.importKind !== 'type')) {
        for (const specifier of present.nodes()) {
          delete (specifier as {importKind?: unknown}).importKind
        }
        return false
      }
      for (const path of present.paths()) dropSpecifier(j, root, path)
      return true
    })
    const created = missing.map(({inlineType, inner, outer}) => {
      const specifier = j.importSpecifier(
        j.identifier(inner),
        inner === outer ? null : j.identifier(outer),
      )
      if (inlineType && !typeOnly) Object.assign(specifier, {importKind: 'type'})
      return specifier
    })

    if (existing) {
      existing.node.specifiers = [...(existing.node.specifiers ?? []), ...created]
    } else if (created.length > 0) {
      anchor.insertAfter(
        j.importDeclaration(created, j.stringLiteral(to), typeOnly ? 'type' : 'value'),
      )
    }
  }
}

function addReexports(j: JSCodeshift, additions: Addition[]) {
  for (const {anchor, names, to, typeOnly} of additions) {
    const specifiers = names.map(({inlineType = false, inner, outer}) =>
      exportSpecifier(j, inner, outer, inlineType && !typeOnly),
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
 * Finds the uses of the data's modules that the codemod can't rewrite safely: `export * from`,
 * `require()` and dynamic `import()`. Namespace imports are `rewriteNamespaces`'.
 */
/** Test helpers that take a module path and replace or load its exports. */
const MOCKS = new Set([
  'doMock',
  'importActual',
  'importMock',
  'mock',
  'requireActual',
  'requireMock',
])

function mockMovedNote(moved: MovedExport, mock: string, spreads: boolean): string {
  const as = moved.toName ? ` as \`${moved.toName}\`` : ''
  const spread = spreads ? ', with the same spread of the original module' : ''
  return `v7 exports it from \`${moved.to}\`${as}, so overriding it in a mock of \`${moved.from}\` no longer reaches it. Move it into \`${mock}('${moved.to}', …)\`${spread}.`
}

interface MockOverrides {
  keys: string[]
  spreads: boolean
}

function unwrapExpression(j: JSCodeshift, node: unknown): unknown {
  let current = node
  while (j.TSAsExpression.check(current) || j.TSSatisfiesExpression.check(current)) {
    current = current.expression
  }
  return current
}

function mockOverrides(j: JSCodeshift, factory: unknown): MockOverrides | undefined {
  if (!j.ArrowFunctionExpression.check(factory) && !j.FunctionExpression.check(factory)) {
    return undefined
  }
  const {body} = factory
  const returned = j.BlockStatement.check(body)
    ? body.body.findLast((statement) => j.ReturnStatement.check(statement))
    : undefined
  const result = unwrapExpression(
    j,
    j.BlockStatement.check(body) ? (returned as {argument?: unknown} | undefined)?.argument : body,
  )
  if (!j.ObjectExpression.check(result)) return undefined

  const keys: string[] = []
  let spreads = false
  for (const property of result.properties) {
    if (j.SpreadElement.check(property) || j.SpreadProperty.check(property)) {
      spreads = true
    } else if ('key' in property && !('computed' in property && property.computed)) {
      const name = nameOf(property.key)
      if (name !== undefined) keys.push(name)
    }
  }
  return {keys, spreads}
}

function calleeName(j: JSCodeshift, callee: unknown): string {
  if (!j.MemberExpression.check(callee) || !j.Identifier.check(callee.property)) return 'mock'
  return j.Identifier.check(callee.object)
    ? `${callee.object.name}.${callee.property.name}`
    : callee.property.name
}

function findUnsupported(
  j: JSCodeshift,
  root: Collection,
  file: string,
  index: ExportIndex,
): UnsupportedFinding[] {
  const findings: UnsupportedFinding[] = []
  const affects = (from: string, name: string) =>
    index.moved.has(key(from, name)) || index.removed.has(key(from, name))
  const add = (
    from: string,
    name: string,
    reason: UnsupportedFinding['reason'],
    path: ASTPath,
    noteOverride?: string,
  ) => {
    if (
      findings.some(
        (finding) => finding.name === name && finding.from === from && finding.reason === reason,
      )
    ) {
      return
    }
    const note =
      noteOverride ??
      (name === '*'
        ? undefined
        : (index.moved.get(key(from, name))?.note ?? index.removed.get(key(from, name))?.note))
    findings.push({
      file,
      from,
      line: lineOf(path.node),
      name,
      reason,
      type: 'unsupported',
      ...(note ? {note} : {}),
      ...(index.removedEntries.has(from) ? {removedEntry: true} : {}),
    })
  }
  /** A module path the data knows: one whose exports changed, or an entry v7 removed. */
  const known = (from: string | undefined): from is string =>
    from !== undefined && (index.sources.has(from) || index.removedEntries.has(from))

  // `import 'sanity/desk'` loads a module v7 may not have
  for (const path of root.find(j.ImportDeclaration).paths()) {
    const from = nameOf(path.node.source)
    if (
      known(from) &&
      (path.node.specifiers ?? []).length === 0 &&
      index.removedEntries.has(from)
    ) {
      add(from, '*', 'side-effect', path)
    }
  }

  // `import desk = require('sanity/desk')`
  for (const path of root.find(j.TSImportEqualsDeclaration).paths()) {
    const reference = path.node.moduleReference
    const from = j.TSExternalModuleReference.check(reference)
      ? nameOf(reference.expression)
      : undefined
    if (known(from)) add(from, '*', 'import-equals', path)
  }

  // `import('sanity/desk').StructureBuilder` and `typeof import('sanity/desk')` in types
  for (const path of root.find(j.TSImportType).paths()) {
    const from = nameOf(path.node.argument)
    if (!known(from)) continue
    const {qualifier} = path.node
    const name = j.Identifier.check(qualifier) ? qualifier.name : undefined
    if (name === undefined) add(from, '*', 'import-type', path)
    else if (affects(from, name) || index.removedEntries.has(from)) {
      add(from, name, 'import-type', path)
    }
  }

  // `declare module 'sanity/desk' {…}` augments a module that may have moved or gone
  for (const path of root.find(j.TSModuleDeclaration).paths()) {
    const from = nameOf(path.node.id)
    if (j.StringLiteral.check(path.node.id) && known(from)) add(from, '*', 'declare-module', path)
  }

  for (const path of root.find(j.ExportAllDeclaration).paths()) {
    const from = nameOf(path.node.source)
    if (from && index.sources.has(from)) add(from, '*', 'export-all', path)
  }

  for (const path of root.find(j.CallExpression).paths()) {
    const {arguments: args, callee} = path.node
    const from = nameOf(args[0])
    if (!known(from) || !j.StringLiteral.check(args[0])) continue
    const reason =
      j.Identifier.check(callee) && callee.name === 'require'
        ? 'require'
        : callee.type === 'Import'
          ? 'dynamic-import'
          : undefined
    if (!reason) {
      // A path as a string: `vi.mock('sanity/desk')`, `require.resolve('sanity/desk')`
      // A mock replaces the module's exports, so one of a changed module can go stale; any other
      // use of the path only breaks when v7 removes the entry
      const mocks =
        j.MemberExpression.check(callee) &&
        j.Identifier.check(callee.property) &&
        MOCKS.has(callee.property.name)
      const overrides = mocks ? mockOverrides(j, args[1]) : undefined
      const overridden = overrides?.keys.filter((name) => affects(from, name)) ?? []
      if (overrides && overridden.length > 0) {
        for (const name of overridden) {
          const moved = index.moved.get(key(from, name))
          add(
            from,
            name,
            'module-path',
            path,
            moved && mockMovedNote(moved, calleeName(j, callee), overrides.spreads),
          )
        }
      } else if (mocks || index.removedEntries.has(from)) {
        add(from, '*', 'module-path', path)
      }
      continue
    }

    const awaited = j.AwaitExpression.check(path.parent?.node) ? path.parent : path
    const declarator = awaited.parent?.node
    if (!j.VariableDeclarator.check(declarator) || !j.ObjectPattern.check(declarator.id)) {
      add(from, '*', reason, path)
      continue
    }
    for (const property of declarator.id.properties) {
      const name = 'key' in property ? nameOf(property.key) : undefined
      if (name === undefined) add(from, '*', reason, path)
      else if (affects(from, name)) add(from, name, reason, path)
    }
  }

  return findings
}

/**
 * Drops the imports of removed exports that a config migration stopped using (such as
 * `createAuthStore` once its options moved onto `auth`), and reports them as unused instead.
 */
export function dropNowUnused(j: JSCodeshift, root: Collection, findings: Finding[]): Finding[] {
  return findings.map((finding) => {
    if (finding.type !== 'removed-in-use') return finding
    const specifiers = root
      .find(j.ImportSpecifier)
      .filter(
        (path) =>
          nameOf(path.node.imported) === finding.name &&
          nameOf(path.parent?.node.source) === finding.from,
      )
      .paths()
    const unused = specifiers.filter(
      (path) => !isReferenced(j, root, nameOf(path.node.local) ?? finding.name),
    )
    if (specifiers.length === 0 || unused.length < specifiers.length) return finding
    for (const path of unused) {
      const declaration: ASTPath<ImportDeclaration> = path.parent
      declaration.node.specifiers = (declaration.node.specifiers ?? []).filter(
        (specifier) => specifier !== path.node,
      )
      if (declaration.node.specifiers.length === 0) removeStatement(j, root, declaration)
    }
    return {
      file: finding.file,
      from: finding.from,
      line: finding.line,
      name: finding.name,
      type: 'removed-unused',
    }
  })
}

/**
 * Whether `name` is in use anywhere in the file: declared or read, in any scope, or imported. A
 * property name (`sanity.useSource`, `{useSource: 1}`) doesn't take a name; a binding does.
 */
export function isNameUsed(j: JSCodeshift, root: Collection, name: string): boolean {
  return root
    .find(j.Identifier, {name})
    .some(
      (path) =>
        isReference(j, path) ||
        j.ImportSpecifier.check(path.parent?.node) ||
        j.ImportDefaultSpecifier.check(path.parent?.node) ||
        j.ImportNamespaceSpecifier.check(path.parent?.node),
    )
}

/** A name for a new binding that nothing in the file uses yet. */
function freeName(j: JSCodeshift, root: Collection, base: string, prefix: string): string {
  const taken = (name: string) => isNameUsed(j, root, name)
  if (!taken(base)) return base
  const prefixed = `${prefix}${base[0]!.toUpperCase()}${base.slice(1)}`
  let name = prefixed
  for (let index = 2; taken(name); index++) name = `${prefixed}${index}`
  return name
}

/**
 * Rewrites the members of namespace imports (`import * as sanity from 'sanity'`) that v7 moves or
 * replaces into named imports, and reports the removed ones with their notes. A member whose
 * replacement lives in the same module keeps the namespace, renamed. Uses of the namespace other
 * than reading a member are left for the user, and the import goes once nothing reads it.
 */
function rewriteNamespaces(
  j: JSCodeshift,
  root: Collection,
  file: string,
  index: ExportIndex,
  imports: Map<string, Addition>,
  emptied: ASTPath<ExportNamedDeclaration | ImportDeclaration>[],
): Finding[] {
  const findings: Finding[] = []
  const report = (finding: Finding) => {
    const seen = findings.some(
      (other) =>
        other.type === finding.type &&
        'name' in other &&
        'name' in finding &&
        other.name === finding.name &&
        other.line === finding.line,
    )
    if (!seen) findings.push(finding)
  }

  for (const path of root.find(j.ImportNamespaceSpecifier).paths()) {
    const declaration: ASTPath<ImportDeclaration> = path.parent
    const from = nameOf(declaration.node.source)
    const namespace = nameOf(path.node.local)
    if (!from || !namespace || !index.sources.has(from)) continue
    const programScope = declaration.scope
    const typeOnlyImport = declaration.node.importKind === 'type'
    // Import as a type only when every rewritten read is in a type position
    const pending = new Map<string, {inner: string; outer: string; to: string; typeOnly: boolean}>()

    const references = () =>
      root.find(j.Identifier, {name: namespace}).filter((reference) => {
        if (reference.node.name !== namespace || !isReference(j, reference)) return false
        const declaring = reference.scope?.lookup(namespace)
        return !declaring || declaring === programScope
      })

    // Whether this rewrite moved any read off the namespace, which makes the import its to drop
    let rewritten = false
    for (const reference of references().paths()) {
      const parentPath = reference.parent
      const parent = parentPath?.node
      const line = lineOf(reference.node)
      let member: string | undefined
      let inType = false
      if (
        j.MemberExpression.check(parent) &&
        !parent.computed &&
        parent.object === reference.node
      ) {
        member = nameOf(parent.property)
      } else if (j.TSQualifiedName.check(parent) && parent.left === reference.node) {
        member = nameOf(parent.right)
        inType = true
      } else if (
        j.JSXMemberExpression.check(parent) &&
        (parent.object as unknown) === reference.node
      ) {
        member = nameOf(parent.property)
      }
      if (member === undefined) {
        report({file, from, line, name: '*', reason: 'namespace', type: 'unsupported'})
        continue
      }

      const moved = index.moved.get(key(from, member))
      const removed = index.removed.get(key(from, member))
      const target = moved
        ? {name: moved.toName ?? member, to: moved.to}
        : removed?.replacement
          ? {name: removed.replacement.name, to: removed.replacement.from}
          : undefined

      if (!target) {
        if (removed) {
          report({
            file,
            from,
            line,
            name: member,
            note: removed.note,
            type: 'removed-in-use',
            ...(removed.pr ? {pr: removed.pr} : {}),
          })
        }
        continue
      }

      if (target.to === from) {
        // Same module: keep reading it through the namespace, under its new name
        if (j.JSXMemberExpression.check(parent)) parent.property = j.jsxIdentifier(target.name)
        else if (j.MemberExpression.check(parent)) parent.property = j.identifier(target.name)
        else if (j.TSQualifiedName.check(parent)) parent.right = j.identifier(target.name)
      } else {
        const id = `${target.to}\0${target.name}`
        const existing = root
          .find(j.ImportSpecifier)
          .filter(
            (specifier) =>
              nameOf(specifier.node.imported) === target.name &&
              nameOf(specifier.parent?.node.source) === target.to,
          )
          .nodes()[0]
        const outer =
          pending.get(id)?.outer ??
          (existing
            ? (nameOf(existing.local) ?? target.name)
            : freeName(j, root, target.name, namespace))
        const entry = pending.get(id) ?? {inner: target.name, outer, to: target.to, typeOnly: true}
        entry.typeOnly &&= inType || typeOnlyImport
        pending.set(id, entry)
        parentPath.replace(
          j.JSXMemberExpression.check(parent) ? j.jsxIdentifier(outer) : j.identifier(outer),
        )
        rewritten = true
      }

      report(
        moved
          ? {
              file,
              from,
              internal: moved.internal,
              line,
              name: member,
              note: moved.note,
              to: moved.to,
              type: 'moved',
              ...(moved.toName ? {toName: moved.toName} : {}),
            }
          : {
              file,
              from,
              line,
              name: member,
              note: removed!.note,
              to: target.to,
              toName: target.name,
              type: 'replaced',
            },
      )
    }

    for (const {inner, outer, to, typeOnly} of pending.values()) {
      collect(imports, {anchor: declaration, to, typeOnly}, {inner, outer})
    }
    // Only an import this rewrite emptied goes: one the file never read may be there on purpose,
    // for the stylesheets `sanity` loads, say
    if (rewritten && references().size() === 0) {
      declaration.node.specifiers = (declaration.node.specifiers ?? []).filter(
        (specifier) => specifier !== path.node,
      )
      if (declaration.node.specifiers.length === 0) emptied.push(declaration)
    }
  }

  return findings
}

/**
 * Rewrites the imports and re-exports of exports v7 moves or replaces, renames their references
 * where v7 renames them, and drops the imports of removed exports that the file doesn't use.
 * Returns what it did and what it left for the user.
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

  // The local names this rewrite has given out, with the import each binds, so that two old names
  // with one replacement share its name rather than one of them keeping an alias
  const claimed = new Map<string, string>()

  /** The local name to import `target` under, renaming the file's references when it can. */
  const localNameFor = (
    path: ASTPath,
    local: string,
    target: string,
    to: string,
    aliased: boolean,
  ) => {
    const claim = (name: string) => {
      claimed.set(name, `${to}\0${target}`)
      return name
    }
    if (aliased || local === target) return claim(local)
    const holder = claimed.get(target)
    if (holder === undefined ? isNameTaken(j, root, target, to) : holder !== `${to}\0${target}`) {
      return claim(local)
    }
    renameReferences(j, root, path, local, target)
    return claim(target)
  }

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
      const aliased = local !== name
      const line = specifier.loc?.start.line ?? declaration.loc?.start.line ?? 0
      const typeOnly = declaration.importKind === 'type'
      const inlineType = !typeOnly && inlineImportKind(specifier) === 'type'

      const moved = index.moved.get(key(from, name))
      if (moved) {
        const target = moved.toName ?? name
        const outer = localNameFor(path, local, target, moved.to, aliased)
        collect(
          importAdditions,
          {anchor: path, to: moved.to, typeOnly},
          {inlineType, inner: target, outer},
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
          ...(moved.toName && !aliased && outer !== target ? {keptName: true as const} : {}),
        })
        return false
      }

      const removed = index.removed.get(key(from, name))
      if (!removed) return true
      if (!isReferenced(j, root, local)) {
        findings.push({file, from, line, name, type: 'removed-unused'})
        return false
      }
      const {replacement} = removed
      if (replacement) {
        const outer = localNameFor(path, local, replacement.name, replacement.from, aliased)
        collect(
          importAdditions,
          {anchor: path, to: replacement.from, typeOnly},
          {inlineType, inner: replacement.name, outer},
        )
        findings.push({
          file,
          from,
          line,
          name,
          note: removed.note,
          to: replacement.from,
          toName: replacement.name,
          type: 'replaced',
          ...(!aliased && outer !== replacement.name ? {keptName: true as const} : {}),
        })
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
    const typeOnly = declaration.exportKind === 'type'

    // A re-export keeps the name it exposes, so whoever imports it from this file is unaffected
    const kept = specifiers.filter((specifier) => {
      if (!j.ExportSpecifier.check(specifier)) return true
      const name = nameOf(specifier.local)
      if (!name) return true
      const exported = nameOf(specifier.exported) ?? name
      const line = specifier.loc?.start.line ?? declaration.loc?.start.line ?? 0
      const inlineType = !typeOnly && inlineExportKind(specifier) === 'type'

      const moved = index.moved.get(key(from, name))
      if (moved) {
        collect(
          reexportAdditions,
          {anchor: path, to: moved.to, typeOnly},
          {inlineType, inner: moved.toName ?? name, outer: exported},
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
      const {replacement} = removed
      if (replacement) {
        collect(
          reexportAdditions,
          {anchor: path, to: replacement.from, typeOnly},
          {inlineType, inner: replacement.name, outer: exported},
        )
        findings.push({
          file,
          from,
          line,
          name,
          note: removed.note,
          to: replacement.from,
          toName: replacement.name,
          type: 'replaced',
        })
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

  findings.push(...rewriteNamespaces(j, root, file, index, importAdditions, emptied))
  addImports(j, root, [...importAdditions.values()])
  addReexports(j, [...reexportAdditions.values()])
  // An emptied import may have taken a replacement from the same module back
  for (const path of emptied) if (!path.node.specifiers?.length) removeStatement(j, root, path)

  return [...findings, ...findUnsupported(j, root, file, index)]
}
