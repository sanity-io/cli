import {type Output} from '@sanity/cli-core/types'

/**
 * Lists the prefixed environment variables written into the browser bundle,
 * and says that their values are public. See the "Exposed variables" section of
 * https://www.sanity.io/docs/studio/environment-variables
 *
 * The list covers every prefixed variable, not only the ones the code
 * references: when bundled code reads `import.meta.env` dynamically, Vite
 * inlines the whole env object, so unreferenced variables end up in the
 * output too.
 *
 * @internal
 */
export function logPublicEnvironmentVariables(
  output: Output,
  envVarKeys: string[],
  target: 'app' | 'studio',
): void {
  if (envVarKeys.length === 0) return

  output.log('')
  output.log(
    `The following environment variables are included in the JavaScript bundle and should be considered public, even when the ${target} requires signing in:`,
  )
  for (const key of envVarKeys.toSorted()) {
    output.log(`  - ${key}`)
  }
  output.log('')
}
