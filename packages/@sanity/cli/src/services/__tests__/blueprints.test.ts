import {StackReadError} from '@sanity/blueprints/resolve'
import {runWithCliExecutionContext} from '@sanity/cli-core/executionContext'
import {afterEach, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../blueprints.js'

afterEach(() => {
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
    getDeployedStack({scopeId: 'project-test', scopeType: 'project', stackId: 'ST-test'}),
  )

  await expect(read).rejects.toBeInstanceOf(StackReadError)
  await expect(read).rejects.toMatchObject({
    errorCode: 'NOT_FOUND',
    stackId: 'ST-test',
    status: 404,
  })
  expect(fetch).toHaveBeenCalledTimes(1)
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
