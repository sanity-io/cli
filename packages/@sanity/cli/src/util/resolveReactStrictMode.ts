import {type CliConfig, getSanityEnvVar} from '@sanity/cli-core'

export function resolveReactStrictMode(cliConfig?: CliConfig): boolean | undefined {
  const envValue = getSanityEnvVar('REACT_STRICT_MODE', false)
  if (envValue) {
    return envValue === 'true'
  }
  // Pass `undefined` through when unset so the studio runtime falls back to its
  // own default. `Boolean()` here would force strict mode off, diverging from
  // the behaviour on `main`.
  return cliConfig?.reactStrictMode
}
