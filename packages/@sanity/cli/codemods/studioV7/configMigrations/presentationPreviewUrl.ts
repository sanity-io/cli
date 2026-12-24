// jscodeshift runs transforms from its own install; `Collection#find(j.X)` reads as an array call
/* oxlint-disable n-js/no-unpublished-import, unicorn/no-array-callback-reference */
import {type Collection, type JSCodeshift} from 'jscodeshift'

import {findProperty, lineOf, topLevelValues, valueOf} from '../config'
import {optionsOf, pluginCalls} from './helpers'
import {type ConfigMigration} from './types'

const isFunction = (j: JSCodeshift, value: unknown) =>
  j.ArrowFunctionExpression.check(value) ||
  j.FunctionExpression.check(value) ||
  j.FunctionDeclaration.check(value)

/**
 * What a `previewUrl` value named by an identifier is: a function the file declares, something
 * else it declares, or a binding from elsewhere (an import, a parameter) the codemod can't see.
 */
function namedValue(
  j: JSCodeshift,
  root: Collection,
  name: string,
): 'elsewhere' | 'function' | 'other' {
  const value = topLevelValues(j, root).values.get(name)
  if (value !== undefined) return isFunction(j, value) ? 'function' : 'other'
  const declared = root
    .find(j.FunctionDeclaration)
    .nodes()
    .some((node) => j.Identifier.check(node.id) && node.id.name === name)
  return declared ? 'function' : 'elsewhere'
}

const MESSAGE =
  'Presentation no longer accepts a function for `previewUrl`. Pass the URL as a string, or as `{initial, previewMode}`.'

/** Presentation's `previewUrl` no longer takes a function in Studio v7 (sanity#16575). */
export const presentationPreviewUrl: ConfigMigration = {
  // Plugin options can be set in any module the config imports
  appliesTo: 'anyFile',
  id: 'presentation-preview-url',
  migrate: ({j, root}) =>
    [
      ...pluginCalls(j, root, 'sanity/presentation', 'presentationTool'),
      // The standalone package Studio replaced with `sanity/presentation`
      ...pluginCalls(j, root, '@sanity/presentation', 'presentationTool'),
    ].flatMap((call) => {
      const options = optionsOf(j, root, call)
      const property = options && findProperty(options, 'previewUrl')
      if (!property) return []
      const value = valueOf(property)
      const named = j.Identifier.check(value) ? namedValue(j, root, value.name) : undefined
      if (isFunction(j, value) || j.ObjectMethod.check(property) || named === 'function') {
        return [{action: 'manual', line: lineOf(property), message: MESSAGE}]
      }
      if (named === 'elsewhere') {
        return [
          {
            action: 'manual',
            line: lineOf(property),
            message:
              "`previewUrl` comes from code the codemod can't see. If it's a function, pass the URL as a string, or as `{initial, previewMode}`, instead: Presentation no longer accepts a function.",
          },
        ]
      }
      return []
    }),
  pr: 16_575,
}
