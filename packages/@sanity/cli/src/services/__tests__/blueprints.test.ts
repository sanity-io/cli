import {StackReadError} from '@sanity/blueprints/resolve'
import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../blueprints.js'

const sleep = vi.hoisted(() => vi.fn())

vi.mock('node:timers/promises', () => ({setTimeout: sleep}))

const target = {scopeId: 'project-test', scopeType: 'project', stackId: 'ST-test'} as const

afterEach(() => {
  sleep.mockReset()
  vi.unstubAllEnvs()
})

test.each(['2026-07-01', 'v2026-07-01'])(
  'reads a Stack with invocation credentials, environment and API version %s',
  async (apiVersion) => {
    vi.stubEnv('SANITY_AUTH_TOKEN', 'host-token')
    vi.stubEnv('SANITY_BLUEPRINTS_API_VERSION', apiVersion)
    vi.stubEnv('X_SANITY_LINEAGE', 'host-lineage')
    const stack = {resources: []}
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(Response.json(stack))

    await expect(
      runWithCliExecutionContext({fetch, sanityEnv: 'staging', token: 'invocation-token'}, () =>
        getDeployedStack({scopeId: 'org-test', scopeType: 'organization', stackId: 'ST-test/id'}),
      ),
    ).resolves.toEqual(stack)

    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('https://api.sanity.work/v2026-07-01/blueprints/stacks/ST-test%2Fid')
    expect(init?.method).toBe('GET')
    const headers = new Headers(init?.headers)
    expect(headers.get('authorization')).toBe('Bearer invocation-token')
    expect(headers.get('x-sanity-scope-type')).toBe('organization')
    expect(headers.get('x-sanity-scope-id')).toBe('org-test')
    expect(headers.has('x-sanity-lineage')).toBe(false)
  },
)

test('passes the SDK read error through to the caller', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValue(
      Response.json({errorCode: 'NOT_FOUND', message: 'Stack not found'}, {status: 404}),
    )
  const read = runWithCliExecutionContext({fetch, token: 'invocation-token'}, () =>
    getDeployedStack({...target, retryTransient: true}),
  )

  await expect(read).rejects.toBeInstanceOf(StackReadError)
  await expect(read).rejects.toMatchObject({
    errorCode: 'NOT_FOUND',
    stackId: 'ST-test',
    status: 404,
  })
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(sleep).not.toHaveBeenCalled()
})

test.each([408, 429, 500, 502, 503, 504])(
  'retries a Stack lookup after HTTP %i',
  async (status) => {
    const stack = {resources: []}
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({message: 'Temporary failure'}, {status}))
      .mockResolvedValueOnce(Response.json(stack))
    sleep.mockImplementation(() => {
      expect(fetch).toHaveBeenCalledTimes(1)
    })

    await expect(
      runWithCliExecutionContext({fetch, token: 'invocation-token'}, () =>
        getDeployedStack({...target, retryTransient: true}),
      ),
    ).resolves.toEqual(stack)
    expect(sleep).toHaveBeenCalledExactlyOnceWith(500)
    expect(fetch).toHaveBeenCalledTimes(2)
    for (const [url, init] of fetch.mock.calls) {
      expect(new URL(url.toString()).pathname).toMatch(/\/blueprints\/stacks\/ST-test$/)
      expect(init?.method).toBe('GET')
      const headers = new Headers(init?.headers)
      expect(headers.get('authorization')).toBe('Bearer invocation-token')
      expect(headers.get('x-sanity-scope-id')).toBe(target.scopeId)
      expect(headers.get('x-sanity-scope-type')).toBe(target.scopeType)
    }
  },
)

test.each([
  new DOMException('The operation timed out', 'TimeoutError'),
  Object.assign(new Error('Connection reset'), {code: 'ECONNRESET'}),
  new TypeError('terminated', {
    cause: Object.assign(new Error('other side closed'), {code: 'UND_ERR_SOCKET'}),
  }),
])('retries a Stack lookup after a network failure (%s)', async (error) => {
  const stack = {resources: []}
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockRejectedValueOnce(error)
    .mockResolvedValueOnce(Response.json(stack))

  await expect(
    runWithCliExecutionContext({fetch, token: 'invocation-token'}, () =>
      getDeployedStack({...target, retryTransient: true}),
    ),
  ).resolves.toEqual(stack)
  expect(sleep).toHaveBeenCalledExactlyOnceWith(500)
  expect(fetch).toHaveBeenCalledTimes(2)
})

test('does not retry an aborted Stack lookup', async () => {
  const error = new DOMException('The operation was aborted', 'AbortError')
  const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(error)

  await expect(
    runWithCliExecutionContext({fetch, token: 'invocation-token'}, () =>
      getDeployedStack({...target, retryTransient: true}),
    ),
  ).rejects.toMatchObject({name: 'AbortError'})
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(sleep).not.toHaveBeenCalled()
})

test.each([404, 503])(
  'surfaces the retry response after a 503 followed by a %i',
  async (status) => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({message: 'Unavailable'}, {status: 503}))
      .mockResolvedValueOnce(Response.json({message: 'The final lookup failed'}, {status}))

    await expect(
      runWithCliExecutionContext({fetch, token: 'invocation-token'}, () =>
        getDeployedStack({...target, retryTransient: true}),
      ),
    ).rejects.toMatchObject({name: 'StackReadError', status})
    expect(sleep).toHaveBeenCalledExactlyOnceWith(500)
    expect(fetch).toHaveBeenCalledTimes(2)
  },
)

test('uses one request by default even when a Stack is temporarily unavailable', async () => {
  const fetch = vi
    .fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({message: 'Unavailable'}, {status: 503}))

  await expect(
    runWithCliExecutionContext({fetch, token: 'invocation-token'}, () => getDeployedStack(target)),
  ).rejects.toMatchObject({name: 'StackReadError', status: 503})
  expect(fetch).toHaveBeenCalledTimes(1)
  expect(sleep).not.toHaveBeenCalled()
})

test('requires a token before requesting a Stack', async () => {
  const fetch = vi.fn<typeof globalThis.fetch>()
  await expect(
    runWithCliExecutionContext({fetch}, () =>
      getDeployedStack({scopeId: 'project-test', scopeType: 'project', stackId: 'ST-test'}),
    ),
  ).rejects.toThrow('You must login first')
  expect(fetch).not.toHaveBeenCalled()
})
