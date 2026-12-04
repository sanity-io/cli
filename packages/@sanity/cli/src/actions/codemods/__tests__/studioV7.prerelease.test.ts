import {getLatestVersion} from 'get-latest-version'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {resolvePrerelease, withPrerelease} from '../studioV7/prerelease.js'

vi.mock('get-latest-version', () => ({getLatestVersion: vi.fn()}))

const OLD = '7.0.0-next-major.20261204163449'
const NEW = '7.0.0-next-major.20261204171805'

/** Fake registry: each package's published versions, and where its tag points. */
// The overload `prerelease.ts` calls: a range in the options, one version or none back
const lookup = vi.mocked(
  getLatestVersion as (name: string, options: {range?: string}) => Promise<string | undefined>,
)

function registry(packages: Record<string, {published: string[]; tag?: string}>) {
  lookup.mockImplementation(async (name, options) => {
    const entry = packages[name]
    if (!entry) return undefined
    if (options.range === 'next-major') return entry.tag
    return entry.published.includes(options.range ?? '') ? options.range : undefined
  })
}

beforeEach(() => vi.clearAllMocks())

describe('resolvePrerelease', () => {
  test('takes the newest version every package has, when their tags point at different builds', async () => {
    registry({
      '@sanity/vision': {published: [OLD, NEW], tag: NEW},
      sanity: {published: [OLD, NEW], tag: OLD},
    })

    expect(await resolvePrerelease(['sanity', '@sanity/vision'])).toBe(NEW)
  })

  test('falls back to an older build when the newest is missing for one package', async () => {
    registry({
      '@sanity/vision': {published: [OLD, NEW], tag: NEW},
      sanity: {published: [OLD], tag: OLD},
    })

    expect(await resolvePrerelease(['sanity', '@sanity/vision'])).toBe(OLD)
  })

  test('fails when no version is published for all of them', async () => {
    registry({
      '@sanity/vision': {published: [NEW], tag: NEW},
      sanity: {published: [OLD], tag: OLD},
    })

    await expect(resolvePrerelease(['sanity', '@sanity/vision'])).rejects.toThrow(
      'Could not find one next-major version published for all of sanity, @sanity/vision.',
    )
  })
})

describe('withPrerelease', () => {
  test('replaces ^7 for the packages being installed, and keeps every other pin', async () => {
    registry({sanity: {published: [NEW], tag: NEW}})

    expect(
      await withPrerelease({'@sanity/vision': '^7', react: '^19.3.1', sanity: '^7'}, [
        'sanity',
        'react',
      ]),
    ).toEqual({'@sanity/vision': '^7', react: '^19.3.1', sanity: NEW})
    expect(getLatestVersion).not.toHaveBeenCalledWith('@sanity/vision', expect.anything())
  })

  test('looks nothing up when no ^7 package is installed', async () => {
    expect(await withPrerelease({react: '^19.3.1'}, ['react'])).toEqual({react: '^19.3.1'})
    expect(getLatestVersion).not.toHaveBeenCalled()
  })
})
