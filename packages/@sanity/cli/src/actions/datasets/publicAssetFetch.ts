import {lookup} from 'node:dns'
import {BlockList, isIP, type LookupFunction} from 'node:net'

import {type FetchFunction} from 'get-it'
import {Agent, buildConnector, fetch as fetchAsset} from 'undici'

const nonPublicV4 = new BlockList()
const specialV6 = new BlockList()
const globalV6 = new BlockList()

for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  nonPublicV4.addSubnet(network, prefix)
}

globalV6.addSubnet('2000::', 3, 'ipv6')
for (const [network, prefix] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  specialV6.addSubnet(network, prefix, 'ipv6')
}

function isPublicAddress(address: string): boolean {
  return isIP(address) === 4
    ? !nonPublicV4.check(address)
    : globalV6.check(address, 'ipv6') && !specialV6.check(address, 'ipv6')
}

function privateAssetError(): Error {
  return new Error(
    'Asset URLs must use public network addresses. Pass --allow-private-asset-urls only for trusted import data.',
  )
}

const lookupPublicAddress: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, {...options, all: true}, (error, entries) => {
    if (error) return callback(error, '', 0)
    const addresses = entries.filter(({address}) => isPublicAddress(address))
    const first = addresses[0]
    if (!first) return callback(privateAssetError(), '', 0)
    if (options.all) return callback(null, addresses)
    callback(null, first.address, first.family)
  })
}

export function createPublicAssetFetch(): {close: () => Promise<void>; fetch: FetchFunction} {
  const connect = buildConnector({lookup: lookupPublicAddress})
  const dispatcher = new Agent({
    connect: (options, callback) => {
      // The socket connector doesn't call DNS lookup for IP literals.
      const hostname = options.hostname.replaceAll(/^\[|\]$/g, '')
      if (isIP(hostname) && !isPublicAddress(hostname)) {
        return callback(privateAssetError(), null)
      }
      connect(options, callback)
    },
  })
  const fetch: FetchFunction = async (url, {headers, method, redirect, signal} = {}) => {
    const response = await fetchAsset(url, {
      dispatcher,
      headers: [...new Headers(headers)],
      method,
      redirect,
      signal,
    })
    return {
      arrayBuffer: () => response.arrayBuffer(),
      // Undici exposes Node's types for the same web stream implementation.
      body: response.body as unknown as ReadableStream<Uint8Array> | null,
      headers: new Headers([...response.headers]),
      ok: response.ok,
      redirected: response.redirected,
      status: response.status,
      statusText: response.statusText,
      text: () => response.text(),
      url: response.url,
    }
  }
  return {close: () => dispatcher.destroy(), fetch}
}
