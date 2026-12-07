// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import path from 'node:path'

import {type Collection, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

export type ConfigFile = 'cliConfig' | 'studioConfig'

const CONFIG_FILE = /^sanity\.(cli|config)\.[cm]?[jt]sx?$/

/** Which config file `file` is, by its name, or `undefined` for any other file. */
export function configFileOf(file: string): ConfigFile | undefined {
  const match = CONFIG_FILE.exec(path.basename(file))
  if (!match) return undefined
  return match[1] === 'cli' ? 'cliConfig' : 'studioConfig'
}

type Property = ObjectExpression['properties'][number]

function keyName(property: Property): string | undefined {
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

/** The local names `name` is imported under from `source`. */
export function importedNames(
  j: JSCodeshift,
  root: Collection,
  source: string,
  name: string,
): string[] {
  return root
    .find(j.ImportDeclaration, {source: {value: source}})
    .find(j.ImportSpecifier, {imported: {name}})
    .nodes()
    .map((specifier) => (typeof specifier.local?.name === 'string' ? specifier.local.name : name))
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

/**
 * The workspace objects a studio config declares: the objects passed to `defineConfig`, or
 * exported by default, alone or in an array, directly or through a top-level `const`.
 */
export function findWorkspaces(j: JSCodeshift, root: Collection): ObjectExpression[] {
  const found = new Set<ObjectExpression>()
  const topLevel = topLevelValues(j, root).values

  const defineConfig = new Set(importedNames(j, root, 'sanity', 'defineConfig'))
  const resolve = (node: unknown, seen: Set<string>): void => {
    const value = unwrap(node)
    if (j.ObjectExpression.check(value)) {
      found.add(value)
    } else if (j.ArrayExpression.check(value)) {
      for (const element of value.elements) resolve(element, seen)
    } else if (j.Identifier.check(value) && !seen.has(value.name)) {
      resolve(topLevel.get(value.name), new Set([...seen, value.name]))
    } else if (
      j.CallExpression.check(value) &&
      j.Identifier.check(value.callee) &&
      defineConfig.has(value.callee.name)
    ) {
      resolve(value.arguments[0], seen)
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

/**
 * The workspace objects of the default export in the order Studio loads them, when the file
 * spells out every one: one object, or a list whose every element is an object, directly or
 * through a top-level `const` or `defineConfig`. `undefined` when any element is something else
 * (a spread, a call), since the positions after it can't be known.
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
        const resolved = resolve(element, seen, true)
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
    return undefined
  }

  const exported = root.find(j.ExportDefaultDeclaration).nodes()
  return exported.length === 1 ? resolve(exported[0]!.declaration, new Set(), false) : undefined
}
