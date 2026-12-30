import {spawn} from 'node:child_process'
import path from 'node:path'

import {CLIError} from '@oclif/core/errors'
import {ux} from '@oclif/core/ux'
import {getCliToken} from '@sanity/cli-core'
import {getCliExecutionContext} from '@sanity/cli-core/executionContext'

import {readResourceBindings} from '../../server/resourceBindings.js'
import {type CheckoutStack, inspectCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {resolveStudioBlueprintMode} from '../targets/blueprintMode.js'
import {SCRIPT_BINDINGS_REQUEST, type ScriptBindingsResponse} from './scriptBindings.js'

interface ExecScriptOptions {
  extraArguments: string[]
  flags: {
    blueprints?: boolean
    'mock-browser-env': boolean
    'with-user-token': boolean
  }
  scriptPath: string
  workDir: string
}

export async function execScript(options: ExecScriptOptions): Promise<void> {
  const {extraArguments, flags, scriptPath, workDir} = options
  const mockBrowserEnv = flags['mock-browser-env']
  const withUserToken = flags['with-user-token']

  const resolvedScriptPath = path.resolve(scriptPath)

  const browserEnvPath = new URL('registerBrowserEnv.worker.js', import.meta.url).href
  const scriptRunnerPath = path.join(import.meta.dirname, 'runScript.worker.js')

  // When --with-user-token is specified, resolve the token in the parent process
  // and pass it via environment variable. This avoids a module-instance mismatch where
  // the worker's `getCliClient` import resolves to a different module than the script's
  // `import {getCliClient} from 'sanity/cli'`, causing the __internal__getToken mutation
  // to not propagate.
  let tokenEnv: Record<string, string> = {}
  if (withUserToken) {
    const token = await getCliToken()
    if (!token) {
      throw new CLIError(
        '--with-user-token specified, but no auth token could be found. Run `sanity login`',
      )
    }
    tokenEnv = {SANITY_AUTH_TOKEN: token}
  }

  const nodeArgs = [
    ...(mockBrowserEnv ? ['--import', browserEnvPath] : []),
    scriptRunnerPath,
    resolvedScriptPath,
    ...extraArguments,
  ]

  const studioMode =
    path.extname(resolvedScriptPath) !== '.cjs' && !getCliExecutionContext()
      ? await resolveStudioBlueprintMode(flags.blueprints, workDir)
      : undefined
  const blueprintDir =
    studioMode?.mode === 'blueprints' ? path.dirname(studioMode.blueprintPath) : undefined

  const proc = spawn(process.argv[0], nodeArgs, {
    env: {
      ...process.env,
      SANITY_BASE_PATH: workDir,
      ...tokenEnv,
    },
    stdio: blueprintDir ? ['inherit', 'inherit', 'inherit', 'ipc'] : 'inherit',
  })

  if (blueprintDir) {
    const respondToBindingRequest = async (message: unknown) => {
      if (message !== SCRIPT_BINDINGS_REQUEST) return
      proc.off('message', respondToBindingRequest)
      let response: ScriptBindingsResponse
      try {
        const bindings = await readResourceBindings(blueprintDir, (stack) =>
          warnIfStudioStackDiffers(workDir, stack),
        )
        response = {bindings}
      } catch (error) {
        response = {error: error instanceof Error ? error.message : String(error)}
      }
      if (proc.connected) {
        proc.send(response, (error) => {
          if (error && proc.connected) proc.disconnect()
        })
      }
    }

    proc.on('message', respondToBindingRequest)
  }

  // Signal handlers to forward signals to child process
  const handleExit = (): void => {
    proc.kill()
  }
  const handleSigInt = (): void => {
    proc.kill('SIGINT')
  }
  const handleSigTerm = (): void => {
    proc.kill('SIGTERM')
  }

  process.on('exit', handleExit)
  process.on('SIGINT', handleSigInt)
  process.on('SIGTERM', handleSigTerm)

  return new Promise<void>((resolve, reject) => {
    proc.on('exit', (code, signal) => {
      // Clean up listeners when child process exits
      process.removeListener('exit', handleExit)
      process.removeListener('SIGINT', handleSigInt)
      process.removeListener('SIGTERM', handleSigTerm)

      if (signal) reject(new Error(`Script terminated by signal: ${signal}`))
      else if (code && code !== 0) reject(new Error(`Script exited with code: ${code}`))
      else resolve()
    })
    proc.on('error', (err) => {
      // Clean up listeners on error too
      process.removeListener('exit', handleExit)
      process.removeListener('SIGINT', handleSigInt)
      process.removeListener('SIGTERM', handleSigTerm)
      reject(err)
    })
  })
}

function warnIfStudioStackDiffers(workDir: string, blueprint: CheckoutStack) {
  if (workDir === blueprint.directory) return

  const studio = inspectCheckoutBlueprint(workDir)
  if (!studio || studio.directory === blueprint.directory || 'unlinked' in studio) return

  if (
    'stackId' in studio &&
    studio.stackId === blueprint.stackId &&
    studio.scopeType === blueprint.scopeType &&
    studio.scopeId === blueprint.scopeId
  ) {
    return
  }

  const ignored = 'stackId' in studio ? formatStack(studio) : 'an invalid Stack link'
  const studioDir = path.relative(process.cwd(), studio.directory) || '.'
  const blueprintDir = path.relative(process.cwd(), blueprint.directory) || '.'
  ux.warn(
    `\`sanity exec\` uses the Blueprint's ${formatStack(blueprint)} and ignores ${ignored} in \`${studioDir}\`. ` +
      'Your script may read or write a different project or dataset than you see in `sanity dev`. ' +
      `To change the Stack, run \`sanity blueprints config --edit\` in \`${blueprintDir}\`.`,
  )
}

function formatStack({scopeId, scopeType, stackId}: CheckoutStack) {
  return `Stack ${stackId} (${scopeType} ${scopeId})`
}
