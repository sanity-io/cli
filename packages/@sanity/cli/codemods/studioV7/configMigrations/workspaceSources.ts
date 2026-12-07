// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {
  findProperty,
  hasSpread,
  keyName,
  lineOf,
  optionAt,
  removeProperty,
  valueOf,
} from '../config'
import {type MigrationFinding, optionsOf, pluginCalls} from './helpers'
import {type ConfigMigration} from './types'

const MANUAL_SOURCES =
  "Studio v7 removes workspace sources and ignores `unstable_sources`. Move the source's options (`schema`, `plugins` and so on) onto the workspace. A source with a different project or dataset becomes a workspace of its own, with its own `name` and `basePath`."

/** Keys of a source that don't move onto the workspace, because the workspace has its own. */
const IDENTITY = new Set(['basePath', 'icon', 'name', 'subtitle', 'title'])

const textOf = (j: JSCodeshift, node: unknown) => j(node as never).toSource()

/**
 * Folds a single source into its workspace when nothing differs but options the workspace doesn't
 * set. Returns why it can't otherwise.
 */
function flatten(
  j: JSCodeshift,
  workspace: ObjectExpression,
  sources: unknown,
): string | undefined {
  // A key the workspace seems not to set may come from the spread, and moving it in would override it
  if (hasSpread(workspace)) return 'a spread workspace'
  if (!j.ArrayExpression.check(sources) || sources.elements.length !== 1) return 'not one source'
  const [source] = sources.elements
  if (!j.ObjectExpression.check(source)) return 'not an object literal'

  const moves: ObjectExpression['properties'] = []
  for (const property of source.properties) {
    const name = keyName(property)
    if (!name) return 'spreads or computed keys'
    if (IDENTITY.has(name)) continue

    const existing = findProperty(workspace, name)
    if (!existing) {
      moves.push(property)
    } else if (textOf(j, valueOf(existing)) !== textOf(j, valueOf(property))) {
      return `different \`${name}\``
    }
  }

  removeProperty(workspace, 'unstable_sources')
  workspace.properties.push(...moves)
  return undefined
}

/**
 * Studio v7 removes workspace sources (sanity#17028). A single source with the workspace's own
 * project and dataset folds into the workspace; anything else needs a person.
 */
export const workspaceSources: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'workspace-sources',
  migrate: ({j, root, workspaces}) => {
    const findings: MigrationFinding[] = []

    for (const workspace of workspaces) {
      const found = optionAt(j, root, workspace, ['unstable_sources'])
      if (!found) continue
      const {property} = found
      const line = lineOf(property)
      // Sources written in a const the workspace spreads in can't move onto the workspace from there
      const problem =
        found.holder === workspace ? flatten(j, workspace, valueOf(property)) : 'a spread workspace'
      findings.push(
        problem
          ? {action: 'manual', line, message: MANUAL_SOURCES}
          : {
              action: 'applied',
              line,
              message: "Moved the options of the workspace's only source onto the workspace.",
            },
      )
    }

    for (const call of pluginCalls(j, root, 'sanity/structure', 'structureTool')) {
      const options = optionsOf(j, root, call)
      const removed = options && removeProperty(options, 'source')
      if (removed) {
        if (options.properties.length === 0) call.arguments = []
        findings.push({
          action: 'applied',
          line: lineOf(removed),
          message: 'Removed `source` from `structureTool()`: panes always use the workspace in v7.',
        })
      }
    }

    return findings
  },
  outside: ({paths}) => (paths.includes('unstable_sources') ? MANUAL_SOURCES : undefined),
  pr: 17_028,
}
