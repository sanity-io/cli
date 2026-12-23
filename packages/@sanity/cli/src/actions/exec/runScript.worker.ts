import {once} from 'node:events'
import {extname} from 'node:path'

import {doImport} from '@sanity/cli-core'
import {sanityResourceBindingsPlugin} from '@sanity/cli-core/tasks'
import {createRunnableDevEnvironment, mergeConfig, resolveConfig} from 'vite'

import {SCRIPT_BINDINGS_REQUEST, type ScriptBindingsResponse} from './scriptBindings.js'

const scriptPath = process.argv[2]
const scriptArguments = process.argv.slice(3)

if (!scriptPath) {
  throw new Error('No script path provided')
}

// Make process.argv match direct Node script execution rather than exposing this worker.
process.argv = [process.argv[0], scriptPath, ...scriptArguments]

async function requestBindings() {
  const response = once(process, 'message') as Promise<[ScriptBindingsResponse]>
  process.send?.(SCRIPT_BINDINGS_REQUEST)
  const [message] = await response
  process.disconnect?.()
  // Node leaves these methods defined after disconnecting the binding channel.
  Reflect.deleteProperty(process, 'send')
  Reflect.deleteProperty(process, 'disconnect')
  if ('error' in message) throw new Error(message.error)
  return message.bindings
}

let bindings: ReturnType<typeof requestBindings> | undefined

if (extname(scriptPath) === '.cjs') {
  // Vite's module runner evaluates modules as ESM, which makes `require` calls in CommonJS scripts
  // fail with ERR_AMBIGUOUS_MODULE_SYNTAX. Node loads `.cjs` files natively.
  await doImport(scriptPath)
} else {
  // This mirrors what Vite's `runnerImport` does, but keeps the environment open after the
  // script's top-level evaluation finishes. `runnerImport` closes the module runner as soon as
  // the entry module resolves, so scripts that keep running from a floating promise (for example
  // a `main().catch(...)` entrypoint) fail with "Vite module runner has been closed." on any
  // `import()` evaluated after that point. Instead, the environment is closed on `beforeExit`,
  // once the event loop has drained and the script's pending work has settled.
  const environment = createRunnableDevEnvironment(
    'inline',
    await resolveConfig(
      mergeConfig(
        {
          logLevel: 'error',
          ...(process.send
            ? {
                plugins: [
                  sanityResourceBindingsPlugin({
                    resolveBindings: () => (bindings ??= requestBindings()),
                  }),
                ],
              }
            : {}),
          resolve: {
            ...(process.send
              ? {noExternal: ['@sanity/blueprints', '@sanity/resource-bindings']}
              : {}),
            tsconfigPaths: true,
          },
          root: process.env.SANITY_BASE_PATH || process.cwd(),
        },
        {
          cacheDir: process.cwd(),
          configFile: false,
          envDir: false,
          environments: {
            inline: {
              consumer: 'server',
              dev: {moduleRunnerTransform: true},
              resolve: {
                // `runnerImport` adds `module-sync` only when the running Node version supports
                // that export condition, which every Node version this package supports does.
                conditions: ['node', 'module-sync'],
                external: true,
                mainFields: [],
              },
            },
          },
        },
      ),
      'serve',
    ),
    {hot: false, runnerOptions: {hmr: {logger: false}}},
  )

  let closing: Promise<void> | undefined
  const closeEnvironment = (): Promise<void> => {
    closing ??= environment.close()
    return closing
  }

  await environment.init()

  // `beforeExit` fires when the event loop is empty, which is after any floating async work in
  // the script has settled. Closing the environment there does not keep the process alive: once
  // the close completes, the loop drains again and the process exits normally.
  process.once('beforeExit', closeEnvironment)

  try {
    await environment.runner.import(scriptPath)
  } catch (error) {
    await closeEnvironment()
    throw error
  }
}
