import {describe, expect, test} from 'vitest'

import {getEvalSandboxTarget} from '../config.js'

const project = {
  apiUrl: new URL('https://api.sanity.work'),
  projectId: 'example',
  sanityEnv: 'staging',
  token: 'example-remote-token',
}

describe('eval sandbox target', () => {
  test('uses the configured project when no fixture is provided', () => {
    expect(getEvalSandboxTarget(project)).toEqual({
      allowedDomains: ['api.sanity.work', 'example.api.sanity.work'],
      apiOrigin: 'https://api.sanity.work',
      sanityEnv: 'staging',
      token: 'example-remote-token',
    })
  })

  test.each([
    {hosts: [], mode: 'offline'},
    {hosts: ['www.sanity.work'], mode: 'public read'},
  ])('uses only the case hosts and omits the project token for $mode', ({hosts}) => {
    expect(getEvalSandboxTarget(project, undefined, hosts)).toEqual({
      allowedDomains: hosts,
      apiOrigin: 'https://api.sanity.work',
      sanityEnv: 'staging',
      token: undefined,
    })
  })

  test('keeps a signed-out case offline when it requests no network access', () => {
    expect(getEvalSandboxTarget(project, {offline: true}, ['www.sanity.work'])).toEqual({
      allowedDomains: [],
      apiOrigin: 'https://api.sanity.work',
      sanityEnv: 'staging',
      token: undefined,
    })
  })

  test('rejects a loopback fixture for a signed-out case', () => {
    expect(() => getEvalSandboxTarget(project, {loopbackPort: 49_152}, [])).toThrow(
      'cannot use a loopback API',
    )
  })

  test('gives a loopback fixture only its own endpoint and a dummy token', () => {
    expect(getEvalSandboxTarget(project, {loopbackPort: 49_152})).toEqual({
      allowedDomains: ['127.0.0.1:49152'],
      apiOrigin: 'http://127.0.0.1:49152',
      sanityEnv: 'http://127.0.0.1:49152',
      token: 'local-eval-token',
    })
  })

  test('allows project hostnames for a loopback fixture', () => {
    expect(
      getEvalSandboxTarget(project, {loopbackPort: 49_152, loopbackProjectIds: ['abcdefgh']}),
    ).toEqual({
      allowedDomains: ['localhost:49152', 'abcdefgh.localhost:49152'],
      apiOrigin: 'http://localhost:49152',
      sanityEnv: 'http://localhost:49152',
      token: 'local-eval-token',
    })
    expect(() =>
      getEvalSandboxTarget(project, {
        loopbackPort: 49_152,
        loopbackProjectIds: ['api.example.com'],
      }),
    ).toThrow('valid loopback project IDs')
  })

  test('allows only the matching Sanity asset CDN when an export needs it', () => {
    expect(getEvalSandboxTarget(project, {allowSanityAssetDownloads: true}).allowedDomains).toEqual(
      ['api.sanity.work', 'example.api.sanity.work', 'cdn.sanity.work'],
    )
    expect(
      getEvalSandboxTarget(
        {...project, apiUrl: new URL('https://api.example.com')},
        {allowSanityAssetDownloads: true},
      ).allowedDomains,
    ).toEqual(['api.example.com', 'example.api.example.com'])
  })

  test('keeps the configured environment and isolates offline cases from the API', () => {
    expect(getEvalSandboxTarget(project, {offline: true})).toEqual({
      allowedDomains: [],
      apiOrigin: 'https://api.sanity.work',
      sanityEnv: 'staging',
      token: 'local-eval-token',
    })
  })

  test.each([0, 1.5, 65_536])('rejects invalid fixture port %s', (port) => {
    expect(() => getEvalSandboxTarget(project, {loopbackPort: port})).toThrow('valid loopback port')
  })
})
