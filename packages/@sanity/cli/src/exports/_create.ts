/**
 * Runs `sanity init` for create-sanity, which bundles this module so it can
 * start without installing `@sanity/cli`. The other exports are the oclif
 * command, hooks, and help class its bundled oclif config points to.
 */
import {execute, settings} from '@oclif/core'

import {InitCommand, setBlueprintTokenDigestListener} from '../commands/init.js'

export {setupTelemetry} from '../hooks/prerun/setupTelemetry.js'
export {warnings} from '../hooks/prerun/warnings.js'
export {default as SanityHelp} from '../SanityHelp.js'

/** @internal */
export const commands = {init: InitCommand}

/**
 * @param args - Arguments for `sanity init`
 * @param onTokenDigest - Receives the digest of the auth token a Blueprint setup uses
 * @internal
 */
export async function runInit(
  args: string[],
  onTokenDigest?: (digest: string | null) => void,
): Promise<void> {
  setBlueprintTokenDigestListener(onTokenDigest)
  // Telemetry and help read the command from process.argv, so it must look
  // like `sanity init` was invoked.
  const argv = ['init', ...args, '--from-create']
  process.argv.splice(2, Infinity, ...argv)
  settings.enableAutoTranspile = false
  // oclif prints errors and exits with the command's exit code.
  await execute({args: argv, dir: import.meta.url})
}
