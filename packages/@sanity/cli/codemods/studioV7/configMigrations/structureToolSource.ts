import {lineOf, removeProperty} from '../config'
import {type MigrationFinding, optionsOf, pluginCalls} from './helpers'
import {type ConfigMigration} from './types'

/**
 * Studio v7 removes workspace sources (sanity#17028), and with them `structureTool`'s `source`
 * option: panes always show the workspace. Removes it wherever the tool is configured, since
 * that's often a module of its own. Options it can't read get a finding.
 */
export const structureToolSource: ConfigMigration = {
  appliesTo: 'anyFile',
  id: 'structure-tool-source',
  migrate: ({j, root}) =>
    pluginCalls(j, root, 'sanity/structure', 'structureTool').flatMap(
      (call): MigrationFinding[] => {
        const [argument] = call.arguments
        if (!argument) return []
        const options = optionsOf(j, root, call)
        if (!options) {
          return [
            {
              action: 'manual',
              line: lineOf(call),
              message:
                "Studio v7 removes `structureTool`'s `source` option: panes always use the workspace. The codemod can't read the options passed here, so if they set `source`, remove it.",
            },
          ]
        }
        const removed = removeProperty(options, 'source')
        if (!removed) return []
        if (options.properties.length === 0 && options === argument) call.arguments = []
        return [
          {
            action: 'applied',
            line: lineOf(removed),
            message:
              'Removed `source` from `structureTool()`: panes always use the workspace in v7.',
          },
        ]
      },
    ),
  pr: 17_028,
}
