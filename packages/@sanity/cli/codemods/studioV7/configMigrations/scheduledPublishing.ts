// jscodeshift runs transforms from its own install
/* oxlint-disable n-js/no-unpublished-import */
import {type ObjectExpression} from 'jscodeshift'

import {ensureImport, findProperty, hasSpread, lineOf, removeProperty, valueOf} from '../config'
import {type ConfigMigration} from './types'

const PLUGIN_PACKAGE = '@sanity/scheduled-publishing'
const PLUGIN = 'scheduledPublishing'

/**
 * Studio v7 drops legacy scheduled publishing and ignores the `scheduledPublishing` workspace
 * option (sanity#16702, sanity#17102). Studios that want it install the plugin, which `prepare`
 * asks about and `finalize` installs: it takes the option's `inputDateTimeFormat`, and scheduled
 * drafts are turned off so the plugin's Schedule action is the one the studio shows.
 */
export const scheduledPublishing: ConfigMigration = {
  appliesTo: 'studioConfig',
  id: 'scheduled-publishing',
  migrate: ({j, options, root, workspaces}) => {
    const findings: ReturnType<ConfigMigration['migrate']> = []
    const formats = new Map<ObjectExpression, unknown>()

    for (const workspace of workspaces) {
      const removed = removeProperty(workspace, PLUGIN)
      if (!removed) continue
      const value = valueOf(removed)
      const format = j.ObjectExpression.check(value)
        ? valueOf(findProperty(value, 'inputDateTimeFormat'))
        : undefined
      if (format) formats.set(workspace, format)
      findings.push({
        action: 'applied',
        line: lineOf(removed),
        message: 'Removed the `scheduledPublishing` option, which Studio v7 ignores.',
      })
    }

    if (options.scheduledPublishing !== 'yes') return findings

    if (workspaces.length === 0) {
      return [
        ...findings,
        {
          action: 'manual',
          line: 0,
          message: `Add \`${PLUGIN}()\` from \`${PLUGIN_PACKAGE}\` to the \`plugins\` of every workspace that uses scheduled publishing, and set \`scheduledDrafts: {enabled: false}\` on it.`,
        },
      ]
    }

    const local = ensureImport(j, root, PLUGIN_PACKAGE, PLUGIN)
    for (const workspace of workspaces) {
      const pluginsProperty = findProperty(workspace, 'plugins')
      const plugins = valueOf(pluginsProperty)
      const format = formats.get(workspace)
      const call = j.callExpression(
        j.identifier(local),
        format
          ? [
              j.objectExpression([
                j.objectProperty(j.identifier('inputDateTimeFormat'), format as never),
              ]),
            ]
          : [],
      )

      if (!pluginsProperty && hasSpread(workspace)) {
        // `plugins` may come from the spread, and adding it here would drop those plugins
        findings.push({
          action: 'manual',
          line: lineOf(workspace),
          message: `Add \`${local}()\` to this workspace's \`plugins\`, and set \`scheduledDrafts: {enabled: false}\`: it spreads in another object, which may set \`plugins\`.`,
        })
        continue
      } else if (!pluginsProperty) {
        workspace.properties.push(
          j.objectProperty(j.identifier('plugins'), j.arrayExpression([call])),
        )
      } else if (j.ArrayExpression.check(plugins)) {
        const present = plugins.elements.some(
          (element) =>
            j.CallExpression.check(element) &&
            j.Identifier.check(element.callee) &&
            element.callee.name === local,
        )
        if (present) continue
        plugins.elements.push(call)
      } else {
        findings.push({
          action: 'manual',
          line: lineOf(pluginsProperty),
          message: `Add \`${local}()\` to this workspace's \`plugins\`, and set \`scheduledDrafts: {enabled: false}\`: the codemod only edits a plain array.`,
        })
        continue
      }

      // Scheduled drafts would show a second Schedule action next to the plugin's. A spread may
      // set `scheduledDrafts` already, and the workspace's own key would override it: leave it
      if (!findProperty(workspace, 'scheduledDrafts') && !hasSpread(workspace)) {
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
        message: `Added \`${local}()\` from \`${PLUGIN_PACKAGE}\` to the workspace's plugins, and turned scheduled drafts off so the plugin's Schedule action is the only one.`,
      })
    }

    return findings
  },
  pr: 17_102,
}
