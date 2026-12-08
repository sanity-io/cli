// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import path from 'node:path'

import {
  type Collection,
  type ImportDeclaration,
  type ImportSpecifier,
  type JSCodeshift,
  type ObjectExpression,
} from 'jscodeshift'

import {isReference} from './imports'

export type ConfigFile = 'cliConfig' | 'studioConfig'

const CONFIG_FILE = /^sanity\.(cli|config)\.[cm]?[jt]sx?$/

/** Which config file `file` is, by its name, or `undefined` for any other file. */
export function configFileOf(file: string): ConfigFile | undefined {
  const match = CONFIG_FILE.exec(path.basename(file))
  if (!match) return undefined
  return match[1] === 'cli' ? 'cliConfig' : 'studioConfig'
}

type Property = ObjectExpression['properties'][number]

/** The name of a property's key, or `undefined` for computed keys and spreads. */
/** A property's key as a string, or `undefined` for computed keys and spreads. */
export function keyName(property: Property): string | undefined {
  if (!('key' in property) || ('computed' in property && property.computed)) return undefined
  const {key} = property
  if (key.type === 'Identifier') return key.name
  if (key.type === 'StringLiteral' || key.type === 'Literal') {
    return typeof key.value === 'string' ? key.value : undefined
  }
  return undefined
}

/**
 * Whether the object spreads another one in (`{...defaults, name: 'a'}`). A key it doesn't set
 * may then come from the spread, so adding that key would override what the spread provides.
 */
export function hasSpread(object: ObjectExpression): boolean {
  return object.properties.some(
    (property) => property.type === 'SpreadElement' || property.type === 'SpreadProperty',
  )
}

export function findProperty(object: ObjectExpression, name: string): Property | undefined {
  return object.properties.find((property) => keyName(property) === name)
}

export function removeProperty(object: ObjectExpression, name: string): Property | undefined {
  const property = findProperty(object, name)
  if (property) object.properties = object.properties.filter((other) => other !== property)
  return property
}

/** The value of a plain `key: value` property, or `undefined` for methods and spreads. */
export function valueOf(property: Property | undefined): unknown {
  if (!property || property.type === 'SpreadElement' || property.type === 'SpreadProperty') {
    return undefined
  }
  if (property.type === 'ObjectMethod') return undefined
  return 'value' in property ? property.value : undefined
}

export function lineOf(node: unknown): number {
  if (!node || typeof node !== 'object' || !('loc' in node)) return 0
  const {loc} = node as {loc?: {start: {line: number}} | null}
  return loc?.start.line ?? 0
}

/** Whether an import specifier binds a type only: `import type {X}` or `import {type X}`. */
function isTypeOnly(declaration: ImportDeclaration, specifier: object): boolean {
  return (
    declaration.importKind === 'type' ||
    ('importKind' in specifier && specifier.importKind === 'type')
  )
}

/**
 * The local names `name` is imported under from `source` as a value, which the file can call.
 * `import type {X}` and `import {type X}` bind a type only, so they're left out, unless `types`.
 */
export function importedNames(
  j: JSCodeshift,
  root: Collection,
  source: string,
  name: string,
  {types = false}: {types?: boolean} = {},
): string[] {
  return root
    .find(j.ImportDeclaration, {source: {value: source}})
    .nodes()
    .flatMap((declaration) =>
      (declaration.specifiers ?? []).flatMap((specifier) =>
        j.ImportSpecifier.check(specifier) &&
        specifier.imported.name === name &&
        (types || !isTypeOnly(declaration, specifier))
          ? [typeof specifier.local?.name === 'string' ? specifier.local.name : name]
          : [],
      ),
    )
}

/**
 * Makes a type-only import of `name` from `source` a value import, and returns its local name, or
 * `undefined` when there's none. A value binding still works in every type position, so the file
 * keeps its one import: `import {type X}` loses `type`, and so does `import type {X}` when it
 * imports nothing else. Otherwise `X` moves to an import of its own, so the rest stay type-only.
 */
function valueFromTypeImport(
  j: JSCodeshift,
  root: Collection,
  source: string,
  name: string,
): string | undefined {
  for (const path of root.find(j.ImportDeclaration, {source: {value: source}}).paths()) {
    const declaration = path.node
    const specifier = (declaration.specifiers ?? []).find(
      (candidate): candidate is ImportSpecifier =>
        j.ImportSpecifier.check(candidate) && candidate.imported.name === name,
    )
    if (!specifier) continue
    const local = typeof specifier.local?.name === 'string' ? specifier.local.name : name
    if (declaration.importKind !== 'type') {
      // `import {type X}`
      delete (specifier as {importKind?: unknown}).importKind
      return local
    }
    if (declaration.specifiers?.length === 1) {
      declaration.importKind = 'value'
      return local
    }
    declaration.specifiers = declaration.specifiers?.filter((other) => other !== specifier)
    path.insertAfter(
      j.importDeclaration(
        [j.importSpecifier(j.identifier(name), local === name ? null : j.identifier(local))],
        j.stringLiteral(source),
      ),
    )
    return local
  }
  return undefined
}

/**
 * Imports `name` from `source` as `local` unless the file already imports it, and returns the
 * local name it has.
 */
export function ensureImport(
  j: JSCodeshift,
  root: Collection,
  source: string,
  name: string,
  local = name,
): string {
  const [existing] = importedNames(j, root, source, name)
  if (existing) return existing
  const fromType = valueFromTypeImport(j, root, source, name)
  if (fromType) return fromType

  const specifier = j.importSpecifier(
    j.identifier(name),
    local === name ? null : j.identifier(local),
  )
  const declaration = root.find(j.ImportDeclaration, {source: {value: source}}).paths()[0]
  if (declaration && declaration.node.importKind !== 'type') {
    declaration.node.specifiers = [...(declaration.node.specifiers ?? []), specifier]
    return local
  }

  const created = j.importDeclaration([specifier], j.stringLiteral(source))
  const imports = root.find(j.ImportDeclaration).paths()
  const last = imports.at(-1)
  if (last) last.insertAfter(created)
  else root.get().node.program.body.unshift(created)
  return local
}

function unwrap(node: unknown): unknown {
  let current = node
  while (
    current &&
    typeof current === 'object' &&
    'type' in current &&
    (current.type === 'TSAsExpression' ||
      current.type === 'TSSatisfiesExpression' ||
      current.type === 'ParenthesizedExpression') &&
    'expression' in current
  ) {
    current = current.expression
  }
  return current
}

/** Top-level `const` and `let` values by name, and the local names of `defineConfig`. */
export interface TopLevel {
  /** Calls of these return their argument, so a value they wrap is read through them. */
  identity: Set<string>
  values: Map<string, unknown>
}

export function topLevelValues(j: JSCodeshift, root: Collection): TopLevel {
  const values = new Map<string, unknown>()
  for (const declarator of root.find(j.VariableDeclarator).paths()) {
    // A declarator's parent is its declaration, whose parent is the program or an `export`
    const container = declarator.parent?.parent
    const atTopLevel =
      j.Program.check(container?.node) ||
      (j.ExportNamedDeclaration.check(container?.node) && j.Program.check(container?.parent?.node))
    if (atTopLevel && j.Identifier.check(declarator.node.id)) {
      values.set(declarator.node.id.name, declarator.node.init)
    }
  }
  return {identity: new Set(importedNames(j, root, 'sanity', 'defineConfig')), values}
}

/**
 * The object literal a value stands for: itself, the top-level `const` it names, or the argument
 * of a `defineConfig` call.
 */
export function resolveObject(
  j: JSCodeshift,
  node: unknown,
  topLevel: TopLevel,
  seen = new Set<string>(),
): ObjectExpression | undefined {
  const value = unwrap(node)
  if (j.ObjectExpression.check(value)) return value
  if (j.Identifier.check(value) && !seen.has(value.name)) {
    return resolveObject(
      j,
      topLevel.values.get(value.name),
      topLevel,
      new Set([...seen, value.name]),
    )
  }
  if (
    j.CallExpression.check(value) &&
    j.Identifier.check(value.callee) &&
    topLevel.identity.has(value.callee.name)
  ) {
    return resolveObject(j, value.arguments[0], topLevel, seen)
  }
  return undefined
}

/**
 * Whether a top-level binding only builds config, so editing it changes the config and nothing
 * else: a `const` the file doesn't export, read only as a property value, a spread, a list
 * element, an argument of a plain call (not a method), or through a member (`shared.plugins`).
 */
export function isConfigBinding(j: JSCodeshift, root: Collection, name: string): boolean {
  let declared = false
  for (const path of root.find(j.VariableDeclarator).paths()) {
    if (!j.Identifier.check(path.node.id) || path.node.id.name !== name) continue
    const declaration = path.parent?.node
    const container = path.parent?.parent?.node
    if (!j.VariableDeclaration.check(declaration) || declaration.kind !== 'const') return false
    if (!j.Program.check(container)) return false
    declared = true
  }
  if (!declared) return false

  return root.find(j.Identifier, {name}).every((path) => {
    const parent = path.parent?.node
    if (j.VariableDeclarator.check(parent) && parent.id === path.node) return true
    if (!isReference(j, path)) return true
    if (
      j.ExportSpecifier.check(parent) ||
      j.ExportDefaultDeclaration.check(parent) ||
      j.AssignmentExpression.check(parent)
    ) {
      return false
    }
    return (
      ((j.ObjectProperty.check(parent) || j.Property.check(parent)) &&
        (parent.value === path.node || Boolean(parent.shorthand))) ||
      j.SpreadElement.check(parent) ||
      parent?.type === 'SpreadProperty' ||
      j.ArrayExpression.check(parent) ||
      // `defineConfig(shared)`, `visionTool(options)`, `workspace(shared)`; not `console.log(shared)`
      (j.CallExpression.check(parent) &&
        j.Identifier.check(parent.callee) &&
        parent.arguments.includes(path.node as never)) ||
      (j.MemberExpression.check(parent) && parent.object === path.node) ||
      j.TSAsExpression.check(parent) ||
      j.TSSatisfiesExpression.check(parent)
    )
  })
}

/** The object literal a value stands for, following only bindings that just build config. */
export function configObject(
  j: JSCodeshift,
  root: Collection,
  node: unknown,
  topLevel: TopLevel,
): ObjectExpression | undefined {
  const value = unwrap(node)
  if (j.ObjectExpression.check(value)) return value
  if (j.Identifier.check(value) && isConfigBinding(j, root, value.name)) {
    return resolveObject(j, value, topLevel)
  }
  return undefined
}

/** Where an option is written: the property, and the object literal that holds it. */
export interface OptionLocation {
  holder: ObjectExpression
  property: Property
}

/** A key's property on an object, own or from what it spreads in. The last one wins. */
function locateKey(
  j: JSCodeshift,
  root: Collection,
  object: ObjectExpression,
  key: string,
  topLevel: TopLevel,
): 'unknown' | OptionLocation | undefined {
  for (const property of object.properties.toReversed()) {
    if (property.type === 'SpreadElement' || property.type === 'SpreadProperty') {
      const spread = configObject(j, root, property.argument, topLevel)
      // A spread the codemod can't read may set the key
      if (!spread) return 'unknown'
      const found = locateKey(j, root, spread, key, topLevel)
      if (found) return found
    } else if (keyName(property) === key) {
      return {holder: object, property}
    }
  }
  return undefined
}

/**
 * Where the option at `path` under `object` is written, following object literals, top-level
 * `const`s that only build config (see `isConfigBinding`), and spreads of them. Edits there change
 * every workspace that shares the binding. `undefined` when the option isn't set, or is set where
 * the codemod can't see it.
 */
export function optionAt(
  j: JSCodeshift,
  root: Collection,
  object: ObjectExpression,
  path: string[],
  topLevel: TopLevel = topLevelValues(j, root),
): OptionLocation | undefined {
  let current: ObjectExpression | undefined = object
  for (const [depth, key] of path.entries()) {
    const found = locateKey(j, root, current, key, topLevel)
    if (!found || found === 'unknown') return undefined
    if (depth === path.length - 1) return found
    current = configObject(j, root, valueOf(found.property), topLevel)
    if (!current) return undefined
  }
  return undefined
}

/** The object literal the option at `path` holds, found as `optionAt` finds it. */
export function optionObject(
  j: JSCodeshift,
  root: Collection,
  object: ObjectExpression,
  path: string[],
  topLevel: TopLevel = topLevelValues(j, root),
): ObjectExpression | undefined {
  if (path.length === 0) return object
  const found = optionAt(j, root, object, path, topLevel)
  return found ? configObject(j, root, valueOf(found.property), topLevel) : undefined
}

export type KeySource =
  | {kind: 'none'}
  | {kind: 'own'; property: Property}
  | {kind: 'spread'; object: ObjectExpression; spread: string}
  | {kind: 'unknown'}

/**
 * Where an object's `key` comes from, the way the object is evaluated: the last of its own
 * property and its spreads wins. A spread of a top-level `const` is followed; any other spread
 * makes the answer `unknown`, since it may set the key.
 */
export function keySource(
  j: JSCodeshift,
  object: ObjectExpression,
  key: string,
  topLevel: TopLevel,
): KeySource {
  for (const property of object.properties.toReversed()) {
    if (property.type === 'SpreadElement' || property.type === 'SpreadProperty') {
      const spreadObject = resolveObject(j, property.argument, topLevel)
      if (!spreadObject || !j.Identifier.check(property.argument)) return {kind: 'unknown'}
      const inner = keySource(j, spreadObject, key, topLevel)
      if (inner.kind === 'unknown') return inner
      if (inner.kind !== 'none') {
        return {kind: 'spread', object: spreadObject, spread: property.argument.name}
      }
    } else if (keyName(property) === key) {
      return {kind: 'own', property}
    }
  }
  return {kind: 'none'}
}

function stringValue(j: JSCodeshift, node: unknown): string | undefined {
  return (j.StringLiteral.check(node) || j.Literal.check(node)) && typeof node.value === 'string'
    ? node.value
    : undefined
}

/** A workspace's `name`: a string literal, or a top-level `const` holding one, own or spread in. */
export function workspaceName(
  j: JSCodeshift,
  workspace: ObjectExpression,
  topLevel: TopLevel,
): string | undefined {
  const source = keySource(j, workspace, 'name', topLevel)
  const property =
    source.kind === 'own'
      ? source.property
      : source.kind === 'spread'
        ? findProperty(source.object, 'name')
        : undefined
  const value = valueOf(property)
  const literal = stringValue(j, value)
  // In a template, a name that isn't a literal is usually the function's parameter
  if (literal !== undefined || isTemplate(workspace)) return literal
  return j.Identifier.check(value) ? stringValue(j, topLevel.values.get(value.name)) : undefined
}

/**
 * The object each loaded workspace comes from: by name first; then, with one workspace on each
 * side, that one; then by position, when the config spells out every workspace. A template can
 * be the object of several. Workspaces it can't place have no object.
 */
export function matchWorkspaces<W extends {index: number; name: string}>(
  j: JSCodeshift,
  root: Collection,
  loaded: W[],
  workspaces: ObjectExpression[],
): {object?: ObjectExpression; workspace: W}[] {
  const topLevel = topLevelValues(j, root)
  const byName = new Map<string, ObjectExpression>()
  for (const workspace of workspaces) {
    const name = workspaceName(j, workspace, topLevel)
    if (name !== undefined) byName.set(name, workspace)
  }
  const ordered = orderedWorkspaces(j, root)
  return loaded.map((workspace) => {
    const object =
      byName.get(workspace.name) ??
      (loaded.length === 1 && workspaces.length === 1 ? workspaces[0] : undefined) ??
      (ordered?.length === loaded.length ? ordered[workspace.index] : undefined)
    return object ? {object, workspace} : {workspace}
  })
}

/** Object literals a function returns, each standing for every workspace its calls produce. */
const templates = new WeakSet<ObjectExpression>()

/**
 * Whether a workspace object is a template: returned by a local function or a `.map` callback, so
 * it may produce several workspaces, and its identifiers may be the function's parameters.
 */
export function isTemplate(object: ObjectExpression): boolean {
  return templates.has(object)
}

/** The value a function returns, when it has one `return` (or is an arrow with an expression). */
function returnedValue(j: JSCodeshift, fn: unknown): unknown {
  if (
    !j.FunctionDeclaration.check(fn) &&
    !j.FunctionExpression.check(fn) &&
    !j.ArrowFunctionExpression.check(fn)
  ) {
    return undefined
  }
  if (!j.BlockStatement.check(fn.body)) return fn.body
  const returns: unknown[] = []
  const visit = (node: unknown): void => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) {
      for (const child of node) visit(child)
      return
    }
    // A nested function's returns are its own
    if (
      j.FunctionDeclaration.check(node) ||
      j.FunctionExpression.check(node) ||
      j.ArrowFunctionExpression.check(node)
    ) {
      return
    }
    if (j.ReturnStatement.check(node)) returns.push(node.argument)
    for (const [key, child] of Object.entries(node)) {
      if (key !== 'loc' && key !== 'comments' && key !== 'tokens') visit(child)
    }
  }
  visit(fn.body.body)
  return returns.length === 1 ? returns[0] : undefined
}

/** A function declared at the top level of the file, by `function` or as a `const`. */
function localFunction(
  j: JSCodeshift,
  root: Collection,
  values: Map<string, unknown>,
  name: string,
): unknown {
  const value = unwrap(values.get(name))
  if (j.FunctionExpression.check(value) || j.ArrowFunctionExpression.check(value)) return value
  const program = root.get().node.program as {body: unknown[]}
  return program.body
    .map((statement) =>
      j.ExportNamedDeclaration.check(statement) ? statement.declaration : statement,
    )
    .find(
      (statement) =>
        j.FunctionDeclaration.check(statement) &&
        j.Identifier.check(statement.id) &&
        statement.id.name === name,
    )
}

/** A call that builds workspaces from a template: a local function, or `.map` with a callback. */
function templateCall(
  j: JSCodeshift,
  root: Collection,
  values: Map<string, unknown>,
  value: unknown,
  seen: Set<string>,
): {array?: unknown; name?: string; returned: unknown} | undefined {
  if (!j.CallExpression.check(value)) return undefined
  const {callee} = value
  if (j.Identifier.check(callee) && !seen.has(callee.name)) {
    const returned = returnedValue(j, localFunction(j, root, values, callee.name))
    return returned === undefined ? undefined : {name: callee.name, returned}
  }
  if (
    j.MemberExpression.check(callee) &&
    !callee.computed &&
    j.Identifier.check(callee.property) &&
    callee.property.name === 'map'
  ) {
    const returned = returnedValue(j, value.arguments[0])
    return returned === undefined ? undefined : {array: callee.object, returned}
  }
  return undefined
}

/**
 * The workspace objects a studio config declares: the objects passed to `defineConfig`, or
 * exported by default, alone or in an array, directly, through a top-level `const`, or returned
 * by a local function or a `.map` callback (a template, see `isTemplate`).
 */
export function findWorkspaces(j: JSCodeshift, root: Collection): ObjectExpression[] {
  const found = new Set<ObjectExpression>()
  const topLevel = topLevelValues(j, root).values

  const defineConfig = new Set(importedNames(j, root, 'sanity', 'defineConfig'))
  const resolve = (node: unknown, seen: Set<string>, template = false): void => {
    const value = unwrap(node)
    if (j.ObjectExpression.check(value)) {
      found.add(value)
      if (template) templates.add(value)
    } else if (j.ArrayExpression.check(value)) {
      for (const element of value.elements) resolve(element, seen, template)
    } else if (j.SpreadElement.check(value)) {
      resolve(value.argument, seen, template)
    } else if (j.Identifier.check(value) && !seen.has(value.name)) {
      resolve(topLevel.get(value.name), new Set([...seen, value.name]), template)
    } else if (
      j.CallExpression.check(value) &&
      j.Identifier.check(value.callee) &&
      defineConfig.has(value.callee.name)
    ) {
      resolve(value.arguments[0], seen, template)
    } else {
      const call = templateCall(j, root, topLevel, value, seen)
      if (call) resolve(call.returned, call.name ? new Set([...seen, call.name]) : seen, true)
    }
  }

  for (const call of root.find(j.CallExpression).nodes()) {
    if (j.Identifier.check(call.callee) && defineConfig.has(call.callee.name)) {
      resolve(call.arguments[0], new Set())
    }
  }
  for (const declaration of root.find(j.ExportDefaultDeclaration).nodes()) {
    resolve(declaration.declaration, new Set())
  }

  return [...found]
}

/** A plugin `definePlugin` builds from an object the codemod can edit. */
export interface FoundPlugin {
  object: ObjectExpression

  /** Its `name`, when that's a string literal. */
  name?: string
}

/**
 * The plugins the file builds with `definePlugin` from `sanity`: the object it's given, directly
 * or through a `const` that only builds config, or the object a function it's given returns
 * (`definePlugin((options) => ({...}))`).
 */
export function findPlugins(j: JSCodeshift, root: Collection): FoundPlugin[] {
  const names = new Set(importedNames(j, root, 'sanity', 'definePlugin'))
  if (names.size === 0) return []
  const topLevel = topLevelValues(j, root)

  const returned = (node: unknown): unknown => {
    const value = unwrap(node)
    if (!j.ArrowFunctionExpression.check(value) && !j.FunctionExpression.check(value)) {
      return value
    }
    if (!j.BlockStatement.check(value.body)) return value.body
    const returns = value.body.body.filter((statement) => j.ReturnStatement.check(statement))
    return returns.length === 1 && j.ReturnStatement.check(returns[0])
      ? returns[0].argument
      : undefined
  }

  return root
    .find(j.CallExpression)
    .nodes()
    .filter((call) => j.Identifier.check(call.callee) && names.has(call.callee.name))
    .flatMap((call) => {
      const object = configObject(j, root, returned(call.arguments[0]), topLevel)
      if (!object) return []
      const name = valueOf(findProperty(object, 'name'))
      return [
        {
          object,
          ...(j.StringLiteral.check(name) || j.Literal.check(name)
            ? typeof name.value === 'string'
              ? {name: name.value}
              : {}
            : {}),
        },
      ]
    })
}

/**
 * The workspace objects of the default export in the order Studio loads them, when the file
 * spells out every one: one object, or a list whose every element is an object, directly or
 * through a top-level `const` or `defineConfig`, or returned by a local function. A `.map` over a
 * list the file spells out repeats its callback's object once per element. A template object can
 * so stand at several positions. `undefined` when any element is something else (a spread, a
 * call to an import), since the positions after it can't be known.
 */
export function orderedWorkspaces(
  j: JSCodeshift,
  root: Collection,
): ObjectExpression[] | undefined {
  const topLevel = topLevelValues(j, root).values
  const defineConfig = new Set(importedNames(j, root, 'sanity', 'defineConfig'))

  const resolve = (
    node: unknown,
    seen: Set<string>,
    nested: boolean,
  ): ObjectExpression[] | undefined => {
    const value = unwrap(node)
    if (j.ObjectExpression.check(value)) return [value]
    if (j.ArrayExpression.check(value) && !nested) {
      const objects: ObjectExpression[] = []
      for (const element of value.elements) {
        // A spread adds the workspaces of a list, when that list is spelled out too
        const resolved = j.SpreadElement.check(element)
          ? resolve(element.argument, seen, false)
          : resolve(element, seen, true)
        if (!resolved) return undefined
        objects.push(...resolved)
      }
      return objects
    }
    if (j.Identifier.check(value) && !seen.has(value.name) && topLevel.has(value.name)) {
      return resolve(topLevel.get(value.name), new Set([...seen, value.name]), nested)
    }
    if (
      j.CallExpression.check(value) &&
      j.Identifier.check(value.callee) &&
      defineConfig.has(value.callee.name)
    ) {
      return resolve(value.arguments[0], seen, nested)
    }
    const call = templateCall(j, root, topLevel, value, seen)
    if (call?.name) return resolve(call.returned, new Set([...seen, call.name]), nested)
    if (call && !nested) {
      const list = unwrap(
        j.Identifier.check(call.array) ? topLevel.get(call.array.name) : call.array,
      )
      const one = resolve(call.returned, seen, true)
      if (!j.ArrayExpression.check(list) || one?.length !== 1) return undefined
      if (list.elements.some((element) => !element || element.type === 'SpreadElement')) {
        return undefined
      }
      return list.elements.map(() => one[0]!)
    }
    return undefined
  }

  const exported = root.find(j.ExportDefaultDeclaration).nodes()
  return exported.length === 1 ? resolve(exported[0]!.declaration, new Set(), false) : undefined
}
