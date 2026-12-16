import {lineOf, resolveObject, topLevelValues} from '../config'
import {pluginCalls} from './helpers'
import {type ConfigMigration} from './types'

const LAZY = 'sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy'

const FIX =
  "Remove it. In a document action or input that should react to edits before they're saved, pass `{listener: 'document'}` instead."

/**
 * `useValidationStatus` ignores the `requirePublishedReferences` boolean in Studio v7: validation
 * follows the listener, which defaults to saved changes only (sanity#16066).
 */
export const validationStatusPublishedReferences: ConfigMigration = {
  // Hooks are called from any module, and the import may already point at the lazy entry
  appliesTo: 'anyFile',
  id: 'validation-status-published-references',
  migrate: ({j, root}) => {
    const topLevel = topLevelValues(j, root)
    return [
      ...pluginCalls(j, root, 'sanity', 'useValidationStatus'),
      ...pluginCalls(j, root, LAZY, 'useValidationStatus'),
    ].flatMap((call) => {
      const third = call.arguments[2]
      if (!third || resolveObject(j, third, topLevel)) return []
      const boolean =
        j.BooleanLiteral.check(third) ||
        (j.Literal.check(third) && typeof third.value === 'boolean')
      return [
        {
          action: 'manual',
          line: lineOf(call),
          message: boolean
            ? `Studio v7 ignores the third argument of \`useValidationStatus\` (\`requirePublishedReferences\`): validation sees saved changes only, whether it's \`true\` or \`false\`. ${FIX}`
            : `If the third argument of \`useValidationStatus\` is the \`requirePublishedReferences\` boolean, Studio v7 ignores it: validation sees saved changes only, whether it's \`true\` or \`false\`. ${FIX}`,
        },
      ]
    })
  },
  pr: 16_066,
}
