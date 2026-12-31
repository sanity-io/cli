import {type LookupFunction} from 'node:net'

import {type buildConnector} from 'undici'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {createPublicAssetFetch} from '../publicAssetFetch.js'

const {connectSocket, fetchAsset, lookupDns, setConnect, setLookup} = vi.hoisted(() => ({
  connectSocket: vi.fn(),
  fetchAsset: vi.fn(),
  lookupDns: vi.fn(),
  setConnect: vi.fn<(connect: ReturnType<typeof buildConnector>) => void>(),
  setLookup: vi.fn<(lookup: LookupFunction) => void>(),
}))

vi.mock('node:dns', () => ({lookup: lookupDns}))

vi.mock('undici', () => ({
  Agent: class {
    constructor({connect}: {connect: ReturnType<typeof buildConnector>}) {
      setConnect(connect)
    }

    destroy() {
      return Promise.resolve()
    }
  },
  buildConnector: ({lookup}: {lookup: LookupFunction}) => {
    setLookup(lookup)
    return connectSocket
  },
  fetch: fetchAsset,
}))

afterEach(() => {
  vi.resetAllMocks()
})

describe('public asset fetch', () => {
  test('returns the response from the same transport as the guarded connector', async () => {
    fetchAsset.mockResolvedValueOnce(
      new Response('fixture asset', {headers: {'content-type': 'text/plain'}}),
    )
    const asset = createPublicAssetFetch()
    const response = await asset.fetch('https://example.com/asset')

    expect(fetchAsset).toHaveBeenCalledWith(
      'https://example.com/asset',
      expect.objectContaining({dispatcher: expect.anything()}),
    )
    expect(response.headers.get('content-type')).toBe('text/plain')
    expect(await response.text()).toBe('fixture asset')
    await asset.close()
  })

  test.each(['127.0.0.1', '10.0.0.1', '169.254.0.1', '[::1]', '[fc00::1]', '[fe80::1]'])(
    'rejects connections to %s before opening a socket',
    async (hostname) => {
      const asset = createPublicAssetFetch()
      const connect = setConnect.mock.calls[0]![0]
      const result = vi.fn()
      connect({hostname, port: '443', protocol: 'https:'}, result)

      expect(result).toHaveBeenCalledWith(
        expect.objectContaining({message: expect.stringContaining('public network addresses')}),
        null,
      )
      expect(connectSocket).not.toHaveBeenCalled()
      await asset.close()
    },
  )

  test('checks a new destination even after connecting to a public origin', async () => {
    const asset = createPublicAssetFetch()
    const connect = setConnect.mock.calls[0]![0]
    const result = vi.fn()

    connect({hostname: 'example.com', port: '443', protocol: 'https:'}, result)
    connect({hostname: '127.0.0.1', port: '443', protocol: 'https:'}, result)

    expect(connectSocket).toHaveBeenCalledOnce()
    expect(result).toHaveBeenCalledWith(
      expect.objectContaining({message: expect.stringContaining('public network addresses')}),
      null,
    )
    await asset.close()
  })

  test('only returns public addresses from DNS to the socket connector', async () => {
    lookupDns.mockImplementation((_name, _options, callback) => {
      callback(null, [
        {address: '10.0.0.1', family: 4},
        {address: '93.184.215.14', family: 4},
        {address: '2001:4860:4860::8888', family: 6},
      ])
    })
    const asset = createPublicAssetFetch()
    const lookup = setLookup.mock.calls[0]![0]
    const callback = vi.fn()

    lookup('example.com', {all: true}, callback)

    expect(callback).toHaveBeenCalledWith(null, [
      {address: '93.184.215.14', family: 4},
      {address: '2001:4860:4860::8888', family: 6},
    ])
    await asset.close()
  })
})
