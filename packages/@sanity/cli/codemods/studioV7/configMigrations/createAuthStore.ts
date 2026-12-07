// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type JSCodeshift} from 'jscodeshift'

import {importedNames, keyName, lineOf, optionAt, topLevelValues, valueOf} from '../config'
import {type MigrationFinding} from './helpers'
import {type ConfigMigration} from './types'

/** What the workspace `auth` key takes (`AuthConfig`), and what the workspace already sets. */
const AUTH_CONFIG = new Set(['apiHost', 'loginMethod', 'providers', 'redirectOnSingle'])
const SET_BY_WORKSPACE = new Set(['dataset', 'projectId'])

const unwrap = (j: JSCodeshift, node: unknown): unknown =>
  j.TSAsExpression.check(node) || j.TSSatisfiesExpression.check(node)
    ? unwrap(j, node.expression)
    : node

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
      ]
    })
  },
  pr: 16_046,
}
