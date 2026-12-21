import {afterEach, describe, expect, test, vi} from 'vitest'

import {getSanityEnvVar} from '../getSanityEnvVar.js'

describe('getSanityEnvVar', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('reads the deprecated studio or app name when SANITY_PUBLIC_ is not set', () => {
    vi.stubEnv('SANITY_STUDIO_SERVER_PORT', '3333')
    vi.stubEnv('SANITY_APP_SERVER_PORT', '3334')

    expect(getSanityEnvVar('SERVER_PORT', false)).toBe('3333')
    expect(getSanityEnvVar('SERVER_PORT', true)).toBe('3334')
  })

  test('prefers the SANITY_PUBLIC_ name', () => {
    vi.stubEnv('SANITY_STUDIO_SERVER_PORT', '3333')
    vi.stubEnv('SANITY_PUBLIC_SERVER_PORT', '4000')

    expect(getSanityEnvVar('SERVER_PORT', false)).toBe('4000')
  })

  test('returns undefined when neither name is set', () => {
    expect(getSanityEnvVar('NOT_SET_ANYWHERE', false)).toBeUndefined()
  })
})
