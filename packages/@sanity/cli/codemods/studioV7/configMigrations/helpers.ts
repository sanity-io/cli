// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import {
  type CallExpression,
  type Collection,
  type JSCodeshift,
  type ObjectExpression,
} from 'jscodeshift'

import {
  configObject,
  importedNames,
  lineOf,
  optionAt,
  optionObject,
  removeProperty,
  topLevelValues,
  valueOf,
} from '../config'
import {isReference} from '../imports'
import {type ConfigMigration} from './types'

export type MigrationFinding = ReturnType<ConfigMigration['migrate']>[number]

/**
 * Removes the key at the end of `path` under `object` where it's written, then every object on
 * the way that it left empty. Returns the removed property's line, or `undefined` when there was
 * nothing to remove. A key written in a shared binding goes for every workspace that uses it.
 */
export function removeNested(
  j: JSCodeshift,
  root: Collection,
  object: ObjectExpression,
  path: string[],
): number | undefined {
  const topLevel = topLevelValues(j, root)
  const found = optionAt(j, root, object, path, topLevel)
  if (!found) return undefined
  const key = path.at(-1)!
  removeProperty(found.holder, key)

  for (let depth = path.length - 1; depth > 0; depth--) {
    const child = optionObject(j, root, object, path.slice(0, depth), topLevel)
    const holder = optionAt(j, root, object, path.slice(0, depth), topLevel)?.holder
    if (!child || !holder || child.properties.length > 0) break
    const removed = removeProperty(holder, path[depth - 1]!)
    const value = valueOf(removed)
    if (j.Identifier.check(value)) dropEmptyConst(j, root, value.name)
  }
  return lineOf(found.property)
}

/**
 * Removes `const name = {}` once nothing reads it: what's left of a binding that only held options
 * the codemod removed, such as `const beta = {form: {enabled: true}}`.
 */
function dropEmptyConst(j: JSCodeshift, root: Collection, name: string) {
  const declarations = root
    .find(j.VariableDeclaration, {kind: 'const'})
    .filter(
      (path) =>
        j.Program.check(path.parent?.node) &&
        path.node.declarations.length === 1 &&
        j.VariableDeclarator.check(path.node.declarations[0]) &&
        j.Identifier.check(path.node.declarations[0].id) &&
        path.node.declarations[0].id.name === name &&
        j.ObjectExpression.check(path.node.declarations[0].init) &&
        path.node.declarations[0].init.properties.length === 0,
    )
  if (declarations.length !== 1) return
  const read = root
    .find(j.Identifier, {name})
    .some(
      (path) =>
        !(j.VariableDeclarator.check(path.parent?.node) && path.parent.node.id === path.node) &&
        isReference(j, path),
    )
  if (!read) declarations.remove()
}

/** Renames a key where it's written, so its value, comments and position stay. */
export function renameKey(
  j: JSCodeshift,
  root: Collection,
  object: ObjectExpression,
  path: string[],
  to: string,
) {
  const property = optionAt(j, root, object, path)?.property
  if (property && 'key' in property) property.key = j.identifier(to)
}

/**
 * The calls of a plugin, such as `visionTool(...)`, by the local names its package import gives
 * it in this file.
 */
export function pluginCalls(
  j: JSCodeshift,
  root: Collection,
  source: string,
  name: string,
): CallExpression[] {
  const names = new Set(importedNames(j, root, source, name))
  return root
    .find(j.CallExpression)
    .nodes()
    .filter((call) => j.Identifier.check(call.callee) && names.has(call.callee.name))
}

/** The first argument of a call, when it's an object literal or a const that only builds config. */
export function optionsOf(
  j: JSCodeshift,
  root: Collection,
  call: CallExpression,
): ObjectExpression | undefined {
  return configObject(j, root, call.arguments[0], topLevelValues(j, root))
}
