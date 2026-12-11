import {type Manifest} from '@module-federation/sdk'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {fetchStartupAssets} from '../fetchStartupAssets.js'

const MANIFEST_URL = 'https://workbench--apps--osyh1iet5.sanity.run/mf-manifest.json'
const ORIGIN = 'https://workbench--apps--osyh1iet5.sanity.run'

const assets = (js: {async?: string[]; sync?: string[]}, css: string[] = []) => ({
  css: {async: [], sync: css},
  js: {async: js.async ?? [], sync: js.sync ?? []},
})

const manifest = {
  exposes: [
    {
      assets: assets({async: ['static/route-D6WYWXa_.js'], sync: ['static/runtime-DCVcm4hj.js']}, [
        'static/ui-VnaW8mhS.css',
      ]),
      id: 'workbench-remote:App',
      name: 'App',
      path: './App',
    },
    {
      assets: assets({sync: ['static/other-AAAAAAAA.js']}),
      id: 'workbench-remote:Other',
      name: 'Other',
      path: './Other',
    },
  ],
  id: 'workbench-remote',
  metaData: {
    buildInfo: {buildName: 'workbench-remote', buildVersion: '1.0.0'},
    globalName: 'workbench-remote',
    name: 'workbench-remote',
    publicPath: 'auto',
    remoteEntry: {name: 'remoteEntry-Cx0xOzVH.js', path: '', type: 'module'},
    type: 'app',
  },
  name: 'workbench-remote',
  remotes: [],
  shared: [
    {
      assets: assets(
        {async: ['static/react-HAu6tubr.js'], sync: ['static/react-runtime-BBBBBBBB.js']},
        ['static/react-CCCCCCCC.css'],
      ),
      hash: '',
      id: 'react',
      name: 'react',
      requiredVersion: '^19.0.0',
      singleton: true,
      version: '19.2.0',
    },
    {
      assets: assets({async: ['static/react-HAu6tubr.js', 'static/dom-DQO9zdjH.js']}),
      hash: '',
      id: 'react-dom',
      name: 'react-dom',
      requiredVersion: '^19.0.0',
      singleton: true,
      version: '19.2.0',
    },
  ],
} satisfies Manifest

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
      css: [`${ORIGIN}/static/ui-VnaW8mhS.css`, `${ORIGIN}/static/react-CCCCCCCC.css`],
      js: [
        `${ORIGIN}/remoteEntry-Cx0xOzVH.js`,
        `${ORIGIN}/static/runtime-DCVcm4hj.js`,
        `${ORIGIN}/static/react-runtime-BBBBBBBB.js`,
        `${ORIGIN}/static/react-HAu6tubr.js`,
        `${ORIGIN}/static/dom-DQO9zdjH.js`,
      ],
    })
  })

  test('resolves files against an explicit public path', async () => {
    respondWith({
      ...manifest,
      metaData: {...manifest.metaData, publicPath: 'https://cdn.example/assets/'},
    } satisfies Manifest)

    const result = await fetchStartupAssets(MANIFEST_URL)

    expect(result?.js[0]).toBe('https://cdn.example/assets/remoteEntry-Cx0xOzVH.js')
  })

  test('returns nothing when the public path is computed in the browser', async () => {
    const {publicPath: _publicPath, ...metaData} = manifest.metaData

    respondWith({
      ...manifest,
      metaData: {...metaData, getPublicPath: 'return location.origin'},
    } satisfies Manifest)

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toBeUndefined()
  })

  test.each([
    ['a 404 response', () => Response.json(manifest, {status: 404})],
    ['a manifest without the App expose', () => Response.json({...manifest, exposes: []})],
    ['a manifest that has no exposes list', () => Response.json({unexpected: true})],
  ])('returns nothing for %s', async (_label, response) => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(response())

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toBeUndefined()
  })

  test('returns nothing when the request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('fetch failed'))

    await expect(fetchStartupAssets(MANIFEST_URL)).resolves.toBeUndefined()
  })
})
