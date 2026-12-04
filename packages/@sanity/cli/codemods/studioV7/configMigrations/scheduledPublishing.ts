// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type CallExpression, type JSCodeshift, type ObjectExpression} from 'jscodeshift'

import {
  ensureImport,
  findProperty,
  importedNames,
  keySource,
  lineOf,
  removeProperty,
  topLevelValues,
  valueOf,
} from '../config'
import {type ConfigMigration} from './types'

const PLUGIN_PACKAGE = '@sanity/scheduled-publishing'
const PLUGIN = 'scheduledPublishing'

type Findings = ReturnType<ConfigMigration['migrate']>

/** `all`, `none`, or the names of the workspaces that use scheduled publishing. */
type Answer = {kind: 'all'} | {kind: 'names'; names: Set<string>} | {kind: 'none'}

export function parseAnswer(value: unknown): Answer {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === 'all' || text === 'yes') return {kind: 'all'}
  if (text === '' || text === 'none' || text === 'no') return {kind: 'none'}
  return {
    kind: 'names',
    names: new Set(
      text
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean),
    ),
  }
}

function stringValue(j: JSCodeshift, node: unknown): string | undefined {
  return j.StringLiteral.check(node) || j.Literal.check(node)
    ? typeof node.value === 'string'
      ? node.value
      : undefined
    : undefined
}

/** Whether a plugins array already calls the plugin under its local name. */
function callsPlugin(j: JSCodeshift, plugins: unknown, local: string): boolean {
  return (
    j.ArrayExpression.check(plugins) &&
    plugins.elements.some(
      (element) =>
        j.CallExpression.check(element) &&
        j.Identifier.check(element.callee) &&
        element.callee.name === local,
    )
  )
}

/**
 * Studio v7 drops legacy scheduled publishing and ignores the `scheduledPublishing` workspace
 * option (sanity#16702, sanity#17102). Studios that want it install the plugin, which `prepare`
 * asks about and `finalize` installs. The answer is `all` (every workspace that didn't turn it off,
 * since it was on by default in v6), `none`, or the names of the workspaces that use it. A
 * workspace that gets the plugin keeps its `inputDateTimeFormat`, and has scheduled drafts turned
 * off so the plugin's Schedule action is the one the studio shows.
 */
export const scheduledPublishing: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'scheduled-publishing',
  migrate: ({j, options, root, workspaces}) => {
    const findings: Findings = []
    const answer = parseAnswer(options.scheduledPublishing)
    const topLevel = topLevelValues(j, root)
    const formats = new Map<ObjectExpression, unknown>()
    const turnedOff = new Set<ObjectExpression>()

    for (const workspace of workspaces) {
      const removed = removeProperty(workspace, PLUGIN)
      if (!removed) continue
      const value = valueOf(removed)
      if (j.ObjectExpression.check(value)) {
        const format = valueOf(findProperty(value, 'inputDateTimeFormat'))
        if (format) formats.set(workspace, format)
        const enabled = valueOf(findProperty(value, 'enabled'))
        if (j.BooleanLiteral.check(enabled) && !enabled.value) turnedOff.add(workspace)
      }
      findings.push({
        action: 'applied',
        line: lineOf(removed),
        message: 'Removed the `scheduledPublishing` option, which Studio v7 ignores.',
      })
    }

    if (answer.kind === 'none') return findings

    // The name the plugin has in this file, imported only once a workspace gets the plugin
    const local = importedNames(j, root, PLUGIN_PACKAGE, PLUGIN)[0] ?? PLUGIN
    let imported = false
    const callFor = (workspace?: ObjectExpression): CallExpression => {
      const format = workspace && formats.get(workspace)
      return j.callExpression(
        j.identifier(local),
        format
          ? [
              j.objectExpression([
                j.objectProperty(j.identifier('inputDateTimeFormat'), format as never),
              ]),
            ]
          : [],
      )
    }
    // On one line, for a message
    const callText = (workspace?: ObjectExpression) => {
      const format = workspace && formats.get(workspace)
      return `${local}(${format ? `{inputDateTimeFormat: ${j(format as never).toSource()}}` : ''})`
    }

    if (workspaces.length === 0) {
      return [
        ...findings,
        {
          action: 'manual',
          line: 0,
          message: `Add \`${callText()}\` from \`${PLUGIN_PACKAGE}\` to the \`plugins\` of every workspace that uses scheduled publishing, and set \`scheduledDrafts: {enabled: false}\` on it.`,
        },
      ]
    }

    // Decide every workspace first: one can spread in another, and inherits its plugins
    const named = new Set<string>()
    const wanted = new Set<ObjectExpression>()
    const undecided = new Set<ObjectExpression>()
    for (const workspace of workspaces) {
      const nameSource = keySource(j, workspace, 'name', topLevel)
      const name =
        nameSource.kind === 'own'
          ? stringValue(j, valueOf(nameSource.property))
          : nameSource.kind === 'spread'
            ? stringValue(j, valueOf(findProperty(nameSource.object, 'name')))
            : undefined
      if (name) named.add(name)
      if (answer.kind === 'names' && name === undefined) undecided.add(workspace)
      else if (answer.kind === 'all' ? !turnedOff.has(workspace) : answer.names.has(name ?? '')) {
        wanted.add(workspace)
      }
    }

    /** The workspace getting the plugin that this one takes its `plugins` from, if any. */
    const inheritedFrom = (object: ObjectExpression): ObjectExpression | undefined => {
      const source = keySource(j, object, 'plugins', topLevel)
      if (source.kind !== 'spread') return undefined
      return wanted.has(source.object) ? source.object : inheritedFrom(source.object)
    }

    for (const workspace of workspaces) {
      if (undecided.has(workspace)) {
        findings.push({
          action: 'manual',
          line: lineOf(workspace),
          message: `The codemod couldn't tell this workspace's name. If it uses scheduled publishing, add \`${callText(workspace)}\` from \`${PLUGIN_PACKAGE}\` to its \`plugins\`, and set \`scheduledDrafts: {enabled: false}\`.`,
        })
        continue
      }
      const parent = inheritedFrom(workspace)
      if (!wanted.has(workspace)) {
        if (parent) {
          findings.push({
            action: 'manual',
            line: lineOf(workspace),
            message: `This workspace takes its \`plugins\` from a workspace that gets \`${PLUGIN}()\`, so it has scheduled publishing too. If it shouldn't, give it its own \`plugins\` without it.`,
          })
        }
        continue
      }
      // It gets the plugin, and scheduled drafts turned off, through what it spreads in
      if (parent) continue

      const plugins = keySource(j, workspace, 'plugins', topLevel)

      const unreadable = `Add \`${callText(workspace)}\` to this workspace's \`plugins\`, and set \`scheduledDrafts: {enabled: false}\``
      let manual: string | undefined
      switch (plugins.kind) {
        case 'none': {
          workspace.properties.push(
            j.objectProperty(j.identifier('plugins'), j.arrayExpression([callFor(workspace)])),
          )
          break
        }
        case 'own': {
          const value = valueOf(plugins.property)
          if (callsPlugin(j, value, local)) continue
          if (j.ArrayExpression.check(value)) value.elements.push(callFor(workspace))
          else manual = `${unreadable}: the codemod only edits a plain array.`
          break
        }
        case 'spread': {
          if (callsPlugin(j, valueOf(findProperty(plugins.object, 'plugins')), local)) continue
          // Keep the plugins the workspace spreads in, and add this one after them
          const spread = j.spreadElement(
            j.memberExpression(j.identifier(plugins.spread), j.identifier('plugins')),
          )
          workspace.properties.push(
            j.objectProperty(
              j.identifier('plugins'),
              j.arrayExpression([spread, callFor(workspace)]),
            ),
          )
          break
        }
        case 'unknown': {
          manual = `${unreadable}: it spreads in a value the codemod can't read, which may set \`plugins\`.`
          break
        }
      }
      if (manual) {
        findings.push({
          action: 'manual',
          line: lineOf(plugins.kind === 'own' ? plugins.property : workspace),
          message: manual,
        })
        continue
      }

      if (!imported) {
        ensureImport(j, root, PLUGIN_PACKAGE, PLUGIN)
        imported = true
      }

      // Scheduled drafts would show a second Schedule action next to the plugin's
      if (!findProperty(workspace, 'scheduledDrafts')) {
        workspace.properties.push(
          j.objectProperty(
            j.identifier('scheduledDrafts'),
            j.objectExpression([
              j.objectProperty(j.identifier('enabled'), j.booleanLiteral(false)),
            ]),
          ),
        )
      }
      findings.push({
        action: 'applied',
        line: lineOf(workspace),
        message: `Added \`${callText(workspace)}\` from \`${PLUGIN_PACKAGE}\` to the workspace's plugins, and turned scheduled drafts off so the plugin's Schedule action is the only one.`,
      })
    }

    if (answer.kind === 'names') {
      for (const name of answer.names) {
        if (named.has(name)) continue
        findings.push({
          action: 'manual',
          line: 0,
          message: `No workspace in this file is named \`${name}\`. Add \`${PLUGIN}()\` from \`${PLUGIN_PACKAGE}\` to it wherever it's configured, and set \`scheduledDrafts: {enabled: false}\`.`,
        })
      }
    }

    return findings
  },
  pr: 17_102,
}
