import {afterEach, describe, expect, test, vi} from 'vitest'

import {fetchStartupAssets} from '../fetchStartupAssets.js'

const MANIFEST_URL = 'https://workbench--apps--osyh1iet5.sanity.run/mf-manifest.json'
const ORIGIN = 'https://workbench--apps--osyh1iet5.sanity.run'

const manifest = {
  exposes: [
    {
      assets: {
        css: {async: [], sync: ['static/ui-VnaW8mhS.css']},
        js: {async: ['static/route-D6WYWXa_.js'], sync: ['static/runtime-DCVcm4hj.js']},
      },
      name: 'App',
    },
    {assets: {js: {async: [], sync: ['static/other-AAAAAAAA.js']}}, name: 'Other'},
  ],
  metaData: {publicPath: 'auto', remoteEntry: {name: 'remoteEntry-Cx0xOzVH.js', path: ''}},
  shared: [
    {assets: {js: {async: ['static/react-HAu6tubr.js'], sync: []}}},
    {assets: {js: {async: ['static/react-HAu6tubr.js', 'static/dom-DQO9zdjH.js'], sync: []}}},
  ],
}

function respondWith(body: unknown, init?: ResponseInit) {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json(body, init))
}

describe('fetchStartupAssets', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('lists the entry, the exposed static chunks and the shared chunks, without lazy chunks', async () => {
    respondWith(manifest)

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toEqual({
      css: [`${ORIGIN}/static/ui-VnaW8mhS.css`],
      js: [
        `${ORIGIN}/remoteEntry-Cx0xOzVH.js`,
        `${ORIGIN}/static/runtime-DCVcm4hj.js`,
        `${ORIGIN}/static/react-HAu6tubr.js`,
        `${ORIGIN}/static/dom-DQO9zdjH.js`,
      ],
    })
  })

  test('resolves files against an explicit public path', async () => {
    respondWith({
      ...manifest,
      metaData: {...manifest.metaData, publicPath: 'https://cdn.example/assets/'},
    })

    const result = await fetchStartupAssets(MANIFEST_URL)

    expect(result?.js[0]).toBe('https://cdn.example/assets/remoteEntry-Cx0xOzVH.js')
  })

  test.each([
    ['a failing response', () => Response.json({}, {status: 404})],
    ['a manifest without the App expose', () => Response.json({...manifest, exposes: []})],
    ['an unreadable manifest', () => Response.json({unexpected: true})],
  ])('returns nothing for %s', async (_label, response) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response())

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toBeUndefined()
  })

  test('returns nothing when the request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toBeUndefined()
  })
})
