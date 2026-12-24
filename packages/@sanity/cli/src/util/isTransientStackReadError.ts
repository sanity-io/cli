import {StackReadError} from '@sanity/blueprints/resolve'
import {isTimeoutError} from '@sanity/cli-core/request'

const transientNetworkCodes = new Set<unknown>([
  'EAI_AGAIN',
  'ECONNREFUSED',
  'ECONNRESET',
  'EHOSTUNREACH',
  'ENETDOWN',
  'ENETUNREACH',
  'ENOTFOUND',
  'EPIPE',
  'ETIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
])

export function isTransientStackReadError(error: unknown): boolean {
  if (error instanceof StackReadError) return [408, 429, 500, 502, 503, 504].includes(error.status)
  if (isTimeoutError(error)) return true
  if (!(error instanceof Error)) return false
  if ('code' in error && transientNetworkCodes.has(error.code)) return true
  const networkError = error.cause
  return (
    networkError instanceof Error &&
    'code' in networkError &&
    transientNetworkCodes.has(networkError.code)
  )
}
