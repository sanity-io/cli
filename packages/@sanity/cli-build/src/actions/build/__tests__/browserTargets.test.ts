import {convertToSystemPath} from '@sanity/cli-test/paths'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getStudioBrowserTarget} from '../browserTargets.js'

const mockGetLocalPackageDir = vi.hoisted(() => vi.fn())
const mockReadPackageJson = vi.hoisted(() => vi.fn())

vi.mock(import('@sanity/cli-core/package-manager'), () => ({
  getLocalPackageDir: mockGetLocalPackageDir,
  readPackageJson: mockReadPackageJson,
}))

const studioDir = convertToSystemPath('/studio')
const V6_BROWSERSLIST = ['node >=22.12', 'baseline 2024']
const V7_BROWSERSLIST = ['node >=24.11', 'baseline 2026 with downstream']

function installSanity(version: string, browserslist?: unknown) {
  mockGetLocalPackageDir.mockReturnValue(convertToSystemPath('/studio/node_modules/sanity'))
  mockReadPackageJson.mockResolvedValue({browserslist, name: 'sanity', version})
}

function versionOf(target: string[], engine: string): number {
  const entry = target.find((value) => value.replace(/[\d.]+$/, '') === engine)
  expect(entry, engine).toBeDefined()
  return Number.parseFloat(entry!.slice(engine.length))
}

describe('#getStudioBrowserTarget', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test.each(['7.0.0-next-major.20261202071208', '7.0.0', '8.1.0'])(
    'targets Baseline 2026 with downstream browsers for sanity %s',
    async (version) => {
      installSanity(version, V7_BROWSERSLIST)

      const target = await getStudioBrowserTarget(studioDir)

      expect(mockGetLocalPackageDir).toHaveBeenCalledWith('sanity', studioDir)
      expect(target).toBeDefined()
      // Newer than Baseline 2024 on every engine. Edge is left out while caniuse-lite does not
      // list the Edge release that Baseline 2026 needs
      for (const [engine, baseline2024] of Object.entries({
        chrome: 130,
        firefox: 132,
        ios: 18.2,
        safari: 18.2,
      })) {
        expect(versionOf(target!, engine), engine).toBeGreaterThan(baseline2024)
      }
    },
  )

  test.each(['6.26.0', '6.27.0-next.20', '5.30.0'])(
    'leaves the Vite default for sanity %s, even with a baseline query',
    async (version) => {
      installSanity(version, V6_BROWSERSLIST)

      expect(await getStudioBrowserTarget(studioDir)).toBeUndefined()
    },
  )

  test.each([
    ['has no browserslist', undefined],
    ['lists no baseline query', ['node >=24.11', 'last 2 versions']],
    ['lists a baseline query this CLI cannot resolve', ['baseline 2030 sideways']],
  ])('leaves the Vite default when sanity v7 %s', async (_, browserslist) => {
    installSanity('7.0.0', browserslist)

    expect(await getStudioBrowserTarget(studioDir)).toBeUndefined()
  })

  test('leaves the Vite default when sanity is not installed', async () => {
    mockGetLocalPackageDir.mockImplementation(() => {
      throw new Error("Cannot find package 'sanity'")
    })

    expect(await getStudioBrowserTarget(studioDir)).toBeUndefined()
  })
})
