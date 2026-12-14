import {describe, expect, test} from 'vitest'

import {unstable_defineService, unstable_defineView} from '../removedViewHelpers.js'

describe('removed view helpers', () => {
  test('unstable_defineView throws an error that names the codemod', () => {
    expect(() => unstable_defineView('tile', {tile: () => null})).toThrow(
      'sanity codemod dashboard-views-v1',
    )
  })

  test('unstable_defineService throws an error that names the codemod', () => {
    expect(() => unstable_defineService('worker', () => {})).toThrow(
      'sanity codemod dashboard-views-v1',
    )
  })
})
