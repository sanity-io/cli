import {type DeployedStack, readDeployedStack, type ScopeType} from '@sanity/blueprints/resolve'
import {getCliToken} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'
import {createRequester} from '@sanity/cli-core/request'
import {getSanityEnv} from '@sanity/cli-core/util'
import {isHttpError} from '@sanity/client'

export async function getDeployedStack({
  scopeId,
  scopeType,
  stackId,
}: {
  scopeId: string
  scopeType: ScopeType
  stackId: string
}): Promise<DeployedStack> {
  const token = await getCliToken()
  if (!token) throw new Error('You must login first - run "sanity login"')

  const context = getCliExecutionContext()
  const environment = getSanityEnv()
  const request = createRequester({
    as: 'text',
    headers: false,
    httpErrors: false,
    timeout: 5 * 60 * 1000,
  })
  return readDeployedStack({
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
  })
}

export function isBlueprintManagedError(error: unknown): boolean {
  if (!isHttpError(error) || error.statusCode !== 403) return false
  const {body} = error.response
  return (
    body !== null &&
    typeof body === 'object' &&
    'errorCode' in body &&
    body.errorCode === 'RESOURCE_MANAGED'
  )
}
