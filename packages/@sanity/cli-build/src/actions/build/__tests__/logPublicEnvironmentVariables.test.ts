import {type Output} from '@sanity/cli-core/types'
import {describe, expect, test, vi} from 'vitest'

import {logPublicEnvironmentVariables} from '../logPublicEnvironmentVariables.js'

function createMockOutput() {
  const log = vi.fn()
  const output = {error: vi.fn(), log, warn: vi.fn()} as unknown as Output
  const lines = () => log.mock.calls.map(([line]) => line as string)
  return {lines, output}
}

describe('logPublicEnvironmentVariables', () => {
  test('logs nothing when there are no variables', () => {
    const {lines, output} = createMockOutput()

    logPublicEnvironmentVariables(output, [], 'studio')

    expect(lines()).toEqual([])
  })

  test('lists the variables in sorted order and says their values are public', () => {
    const {lines, output} = createMockOutput()

    logPublicEnvironmentVariables(
      output,
      ['SANITY_STUDIO_PROJECT_ID', 'SANITY_STUDIO_DATASET'],
      'studio',
    )

    const logged = lines()
    expect(logged[1]).toBe(
      'The following environment variables are included in the JavaScript bundle and should be considered public, even when the studio requires signing in:',
    )
    expect(logged.slice(2, 4)).toEqual([
      '  - SANITY_STUDIO_DATASET',
      '  - SANITY_STUDIO_PROJECT_ID',
    ])
    expect(logged).toHaveLength(5)
  })

  test('names the app when building an app', () => {
    const {lines, output} = createMockOutput()

    logPublicEnvironmentVariables(output, ['SANITY_APP_FOO'], 'app')

    const logged = lines()
    expect(logged[1]).toContain('public, even when the app requires signing in')
  })

  test('does not reorder the input array', () => {
    const {output} = createMockOutput()
    const keys = ['SANITY_STUDIO_B', 'SANITY_STUDIO_A']

    logPublicEnvironmentVariables(output, keys, 'studio')

    expect(keys).toEqual(['SANITY_STUDIO_B', 'SANITY_STUDIO_A'])
  })
})
