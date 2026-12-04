// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference, unicorn/no-array-method-this-argument */
import {
  type CallExpression,
  type Collection,
  type JSCodeshift,
  type ObjectExpression,
} from 'jscodeshift'

import {findProperty, importedNames, lineOf, removeProperty, valueOf} from '../config'
import {type ConfigMigration} from './types'

export type MigrationFinding = ReturnType<ConfigMigration['migrate']>[number]

/** The object literal at `path` under `object`, or `undefined` when any step isn't one. */
export function objectAt(
  j: JSCodeshift,
  object: ObjectExpression,
  path: string[],
): ObjectExpression | undefined {
  let current: ObjectExpression | undefined = object
  for (const key of path) {
    const value: unknown = current ? valueOf(findProperty(current, key)) : undefined
    current = j.ObjectExpression.check(value) ? value : undefined
  }
  return current
}

/**
 * Removes the key at the end of `path` under `object`, then every object on the way that it left
 * empty. Returns the removed property's line, or `undefined` when there was nothing to remove.
 */
export function removeNested(
  j: JSCodeshift,
  object: ObjectExpression,
  path: string[],
): number | undefined {
  const parents = path.slice(0, -1)
  const key = path.at(-1)
  const parent = objectAt(j, object, parents)
  const removed = parent && key ? removeProperty(parent, key) : undefined
  if (!removed) return undefined

  for (let depth = parents.length; depth > 0; depth--) {
    const container = objectAt(j, object, parents.slice(0, depth - 1))
    const child = objectAt(j, object, parents.slice(0, depth))
    if (!container || !child || child.properties.length > 0) break
    removeProperty(container, parents[depth - 1]!)
  }
  return lineOf(removed)
}

/** Renames a key in place, so its value, comments and position stay. */
export function renameKey(j: JSCodeshift, object: ObjectExpression, from: string, to: string) {
  const property = findProperty(object, from)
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

/** The first argument of a call, when it's an object literal. */
export function optionsOf(j: JSCodeshift, call: CallExpression): ObjectExpression | undefined {
  const [options] = call.arguments
  return j.ObjectExpression.check(options) ? options : undefined
}
