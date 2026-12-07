import {subdebug} from '@sanity/cli-core'
import {getLatestVersion} from 'get-latest-version'

const debug = subdebug('codemod:studio-v7:registry')

/** How long one registry lookup may take before it counts as failed. */
const LOOKUP_TIMEOUT_MS = 30_000

/** A package's latest version on npm, or `''` when it can't be looked up in time. */
export async function latestVersion(name: string): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return (
      (await Promise.race([
        getLatestVersion(name),
        new Promise<string>((resolve) => {
          timer = setTimeout(() => resolve(''), LOOKUP_TIMEOUT_MS)
        }),
      ])) ?? ''
    )
  } catch (error) {
    debug('Could not look up the latest version of %s: %s', name, error)
    return ''
  } finally {
    clearTimeout(timer)
  }
}
