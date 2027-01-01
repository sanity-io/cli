import {setTimeout as sleep} from 'node:timers/promises'

import {type DeployedStack, readDeployedStack, type ScopeType} from '@sanity/blueprints/resolve'
import {getCliToken} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {createRequester} from '@sanity/cli-core/request'
import {getSanityEnv} from '@sanity/cli-core/util'
import {type RequesterOptions} from 'get-it'

import {isTransientStackReadError} from '../util/isTransientStackReadError.js'

export async function getDeployedStack({
  retryTransient = false,
  scopeId,
  scopeType,
  stackId,
  timeout = 5 * 60 * 1000,
}: {
  retryTransient?: boolean
  scopeId: string
  scopeType: ScopeType
  stackId: string
  timeout?: RequesterOptions['timeout']
}): Promise<DeployedStack> {
  const token = await getCliToken()
  if (!token) throw new Error('You must login first - run "sanity login"')

  const context = getCliExecutionContext()
  const environment = getSanityEnv()
  const request = createRequester({
    as: 'text',
    headers: false,
    httpErrors: false,
    timeout,
  })
  const options: Parameters<typeof readDeployedStack>[0] = {
    ...(environment === 'production' || environment === 'staging' ? {} : {apiUrl: environment}),
    apiVersion: process.env.SANITY_BLUEPRINTS_API_VERSION?.replace(/^v?/, 'v'),
    env: {SANITY_INTERNAL_ENV: environment},
    fetch: async (input, init) => {
      const {headers, method, signal, url} = new Request(input, init)
      const lineage = context ? undefined : process.env.X_SANITY_LINEAGE
      if (lineage) headers.set('x-sanity-lineage', lineage)

      const response = await request({fetch: context?.fetch, headers, method, signal, url})
      return new Response(response.body || null, {
        headers: response.headers,
        status: response.status,
        statusText: response.statusText,
      })
    },
    scopeId,
    scopeType,
    stackId: encodeURIComponent(stackId),
    token,
  }
  try {
    return await readDeployedStack(options)
  } catch (error) {
    if (!retryTransient || !isTransientStackReadError(error)) throw error
    await sleep(500)
    return readDeployedStack(options)
  }
}
