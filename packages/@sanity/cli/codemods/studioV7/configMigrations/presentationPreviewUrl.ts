import {findProperty, lineOf, valueOf} from '../config'
import {optionsOf, pluginCalls} from './helpers'
import {type ConfigMigration} from './types'

/** Presentation's `previewUrl` no longer takes a function in Studio v7 (sanity#16575). */
export const presentationPreviewUrl: ConfigMigration = {
  // Plugin options can be set in any module the config imports
  appliesTo: 'anyFile',
  id: 'presentation-preview-url',
  migrate: ({j, root}) =>
    pluginCalls(j, root, 'sanity/presentation', 'presentationTool').flatMap((call) => {
      const options = optionsOf(j, root, call)
      const property = options && findProperty(options, 'previewUrl')
      const value = valueOf(property)
      const isFunction = j.ArrowFunctionExpression.check(value) || j.FunctionExpression.check(value)
      return property && (isFunction || j.ObjectMethod.check(property))
        ? [
            {
              action: 'manual',
              line: lineOf(property),
              message:
                'Presentation no longer accepts a function for `previewUrl`. Pass the URL as a string, or as `{initial, previewMode}`.',
            },
          ]
        : []
    }),
  pr: 16_575,
}
