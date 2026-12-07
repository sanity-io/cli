import {optionsOf, pluginCalls, removeNested} from './helpers'
import {type ConfigMigration} from './types'

/** The redesigned Vision is the only Vision in v7, so `beta.redesign` is gone (sanity#16020). */
export const visionBeta: ConfigMigration = {
  // Plugin options can be set in any module the config imports
  appliesTo: 'anyFile',
  id: 'vision-beta',
  migrate: ({j, root}) =>
    pluginCalls(j, root, '@sanity/vision', 'visionTool').flatMap((call) => {
      const options = optionsOf(j, root, call)
      const line = options && removeNested(j, root, options, ['beta', 'redesign'])
      // `visionTool({})` reads as though an option was meant to be there
      if (line !== undefined && options?.properties.length === 0) call.arguments = []
      return line === undefined || !options
        ? []
        : [
            {
              action: 'applied',
              line,
              message:
                'Removed `beta.redesign` from `visionTool()`: the redesigned Vision is the only one in v7.',
            },
          ]
    }),
  pr: 16_020,
}
