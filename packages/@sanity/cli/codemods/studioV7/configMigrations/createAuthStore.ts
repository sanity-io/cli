// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {
  findProperty,
  importedNames,
  keyName,
  lineOf,
  optionAt,
  type TopLevel,
  topLevelValues,
  valueOf,
} from '../config'
import {type MigrationFinding} from './helpers'
import {type ConfigMigration} from './types'

/** What the workspace `auth` key takes (`AuthConfig`), and what the workspace already sets. */
const AUTH_CONFIG = new Set(['apiHost', 'loginMethod', 'providers', 'redirectOnSingle'])
const SET_BY_WORKSPACE = new Set(['dataset', 'projectId'])

const unwrap = (j: JSCodeshift, node: unknown): unknown =>
  j.TSAsExpression.check(node) || j.TSSatisfiesExpression.check(node)
    ? unwrap(j, node.expression)
    : node

/** A string the node stands for: a literal, or a top-level `const` that holds one. */
function stringOf(j: JSCodeshift, node: unknown, topLevel: TopLevel): string | undefined {
  const value = unwrap(j, node)
  if ((j.StringLiteral.check(value) || j.Literal.check(value)) && typeof value.value === 'string') {
    return value.value
  }
  if (j.TemplateLiteral.check(value) && value.expressions.length === 0) {
    return value.quasis[0]?.value.cooked ?? undefined
  }
  return j.Identifier.check(value) && topLevel.values.has(value.name)
    ? stringOf(j, topLevel.values.get(value.name), topLevel)
    : undefined
}

/** How a value reads in a message: a string quoted, anything else as its source. */
function shown(j: JSCodeshift, node: unknown, topLevel: TopLevel): string {
  const value = stringOf(j, node, topLevel)
  if (value !== undefined) return `\`'${value}'\``
  const source = j(node as never).toSource()
  return `\`${source.length > 60 ? `${source.slice(0, 57)}...` : source}\``
}

/**
 * Whether what `createAuthStore` was given for `projectId` and `dataset` is what the workspace
 * sets, since v7 always signs in to the workspace's project and dataset. Two strings are
 * compared, and two of the same expression (`process.env.SANITY_STUDIO_PROJECT_ID`) match.
 */
function compareWithWorkspace(
  j: JSCodeshift,
  root: Parameters<ConfigMigration['migrate']>[0]['root'],
  options: ObjectExpression,
  workspace: ObjectExpression,
  topLevel: TopLevel,
): {differ: string[]; unclear: string[]} {
  const differ: string[] = []
  const unclear: string[] = []
  for (const key of ['projectId', 'dataset']) {
    const given = valueOf(findProperty(options, key))
    if (given === undefined) continue
    const own = valueOf(optionAt(j, root, workspace, [key], topLevel)?.property)
    const [a, b] = [stringOf(j, given, topLevel), stringOf(j, own, topLevel)]
    if (a !== undefined && b !== undefined) {
      if (a !== b)
        differ.push(
          `\`${key}\` is ${shown(j, given, topLevel)}, where the workspace has ${shown(j, own, topLevel)}`,
        )
    } else if (own === undefined || j(given as never).toSource() !== j(own as never).toSource()) {
      unclear.push(`\`${key}\``)
    }
  }
  return {differ, unclear}
}

/**
 * Studio v7 removes `createAuthStore` (sanity#16046): the workspace `auth` key takes its options
 * directly, without `projectId` and `dataset`, which the workspace sets. Unwraps
 * `auth: createAuthStore({...})` when every option is one `auth` takes; the import goes once
 * nothing else uses it.
 */
export const createAuthStore: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'create-auth-store',
  migrate: ({j, root, workspaces}) => {
    const names = new Set(importedNames(j, root, 'sanity', 'createAuthStore'))
    if (names.size === 0) return []
    const topLevel = topLevelValues(j, root)

    return workspaces.flatMap((workspace): MigrationFinding[] => {
      const found = optionAt(j, root, workspace, ['auth'], topLevel)
      const call = found && unwrap(j, valueOf(found.property))
      if (
        !found ||
        !j.CallExpression.check(call) ||
        !j.Identifier.check(call.callee) ||
        !names.has(call.callee.name)
      ) {
        return []
      }
      const line = lineOf(found.property)
      const [options] = call.arguments
      const keys = j.ObjectExpression.check(options)
        ? options.properties.map((property) => keyName(property))
        : undefined
      const unknown = keys?.filter(
        (key) => key === undefined || (!AUTH_CONFIG.has(key) && !SET_BY_WORKSPACE.has(key)),
      )
      if (!j.ObjectExpression.check(options) || !unknown || unknown.length > 0) {
        return [
          {
            action: 'manual',
            line,
            message:
              'Studio v7 removes `createAuthStore`. Pass its options to the workspace `auth` key directly, without `projectId` and `dataset`: the codemod left this one because it passes options `auth` may not take.',
          },
        ]
      }

      // Compare before dropping them: v7 signs in to the workspace's project and dataset
      const {differ, unclear} = compareWithWorkspace(j, root, options, workspace, topLevel)
      options.properties = options.properties.filter(
        (property) => !SET_BY_WORKSPACE.has(keyName(property) ?? ''),
      )
      if ('value' in found.property) found.property.value = options
      return [
        {
          action: 'applied',
          line,
          message:
            'Replaced `createAuthStore(...)` with its options on the `auth` key, without `projectId` and `dataset`, which the workspace sets: Studio v7 removes `createAuthStore`.',
        },
        ...(differ.length > 0
          ? [
              {
                action: 'manual' as const,
                line,
                message: `\`createAuthStore\` was given a different project or dataset than the workspace: ${differ.join('; ')}. Studio v7 signs in to the workspace's project and dataset, and \`auth\` can't name another, so sign-in now uses the workspace's. Check that's the project and dataset editors should sign in to.`,
              },
            ]
          : []),
        ...(unclear.length > 0
          ? [
              {
                action: 'manual' as const,
                line,
                message: `The codemod couldn't tell whether the ${unclear.join(' and ')} given to \`createAuthStore\` ${unclear.length === 1 ? 'is' : 'are'} the workspace's. Studio v7 signs in to the workspace's project and dataset, and \`auth\` can't name another, so check they match.`,
              },
            ]
          : []),
      ]
    })
  },
  pr: 16_046,
}
