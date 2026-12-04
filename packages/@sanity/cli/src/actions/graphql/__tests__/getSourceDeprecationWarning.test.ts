import {describe, expect, test} from 'vitest'

import {getSourceDeprecationWarning} from '../getSourceDeprecationWarning.js'

describe('getSourceDeprecationWarning', () => {
  test('returns undefined without GraphQL APIs', () => {
    expect(getSourceDeprecationWarning()).toBeUndefined()
    expect(getSourceDeprecationWarning([])).toBeUndefined()
  })

  test('returns undefined when no API uses `source`', () => {
    expect(
      getSourceDeprecationWarning([{id: 'production', workspace: 'default'}, {tag: 'staging'}]),
    ).toBeUndefined()
  })

  test('names each API that uses `source` by ID, or by index when it has none', () => {
    expect(
      getSourceDeprecationWarning([
        {id: 'production', workspace: 'default'},
        {id: 'archive', source: 'archive', workspace: 'default'},
        {source: 'default', tag: 'legacy'},
      ]),
    ).toBe(
      'The `source` option for GraphQL APIs is deprecated and will be removed in a future major version (used by GraphQL API "archive", at index 2). Studio v7 removes workspace sources: configure each source as its own workspace in `sanity.config.ts`, then select it with `workspace` in `sanity.cli.ts`.',
    )
  })
})
