import {oneline} from 'oneline'

import {type GraphQLAPIConfig} from './types.js'

/**
 * Returns a warning naming the GraphQL APIs configured with the deprecated `source` option, or
 * `undefined` when none use it.
 */
export function getSourceDeprecationWarning(apis: GraphQLAPIConfig[] = []): string | undefined {
  const names = apis.flatMap((api, index) =>
    api.source === undefined ? [] : [api.id ? `"${api.id}"` : `at index ${index}`],
  )

  if (names.length === 0) {
    return undefined
  }

  return oneline`
    The \`source\` option for GraphQL APIs is deprecated and will be removed in a future major
    version (used by GraphQL API ${names.join(', ')}). Studio v7 removes workspace sources:
    configure each source as its own workspace in \`sanity.config.ts\`, then select it with
    \`workspace\` in \`sanity.cli.ts\`.
  `
}
