import {type Output} from '@sanity/cli-core/types'
import {describe, expect, test, vi} from 'vitest'

import {warnAboutLegacyEnvironmentVariables} from '../warnAboutLegacyEnvironmentVariables.js'

function createMockOutput() {
  const warn = vi.fn()
  const output = {error: vi.fn(), log: vi.fn(), warn} as unknown as Output
  const warnings = () => warn.mock.calls.map(([message]) => message as string)
  return {output, warnings}
}

describe('warnAboutLegacyEnvironmentVariables', () => {
  test('does nothing when only SANITY_PUBLIC_ variables are set', () => {
    const {output, warnings} = createMockOutput()

    warnAboutLegacyEnvironmentVariables(output, {SANITY_PUBLIC_DATASET: 'production'}, 'studio')

    expect(warnings()).toEqual([])
  })

  test('lists each legacy studio variable with its new name, in order', () => {
    const {output, warnings} = createMockOutput()

    warnAboutLegacyEnvironmentVariables(
      output,
      Object.fromEntries([
        ['SANITY_STUDIO_TITLE', 'Studio'],
        ['SANITY_PUBLIC_API_URL', 'https://example.com'],
        ['SANITY_STUDIO_API_URL', 'https://example.com'],
        ['SANITY_PUBLIC_DATASET', 'staging'],
        ['SANITY_STUDIO_DATASET', 'production'],
      ]),
      'studio',
    )

    expect(warnings()).toEqual([
      [
        'The SANITY_STUDIO_ prefix is deprecated and will stop working in the next major version. Rename these environment variables to use SANITY_PUBLIC_:',
        '  - SANITY_STUDIO_API_URL: remove it, SANITY_PUBLIC_API_URL is already set',
        '  - SANITY_STUDIO_DATASET: ignored, because SANITY_PUBLIC_DATASET is set to a different value',
        '  - SANITY_STUDIO_TITLE → SANITY_PUBLIC_TITLE',
        'After you rename them, code that reads process.env.SANITY_STUDIO_* keeps working until the next major version.',
      ].join('\n'),
    ])
  })

  test('only looks at the legacy prefix for the target', () => {
    const {output, warnings} = createMockOutput()

    warnAboutLegacyEnvironmentVariables(
      output,
      {SANITY_APP_TITLE: 'App', SANITY_STUDIO_TITLE: 'Studio'},
      'app',
    )

    expect(warnings()).toHaveLength(1)
    expect(warnings()[0]).toContain('The SANITY_APP_ prefix is deprecated')
    expect(warnings()[0]).toContain('  - SANITY_APP_TITLE → SANITY_PUBLIC_TITLE')
    expect(warnings()[0]).not.toContain('SANITY_STUDIO_TITLE')
  })
})
