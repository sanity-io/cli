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
} from '../config'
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
    removeProperty(holder, path[depth - 1]!)
  }
  return lineOf(found.property)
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
