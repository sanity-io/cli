import {once} from 'node:events'
import {extname} from 'node:path'

import {doImport} from '@sanity/cli-core'
import {sanityResourceBindingsPlugin} from '@sanity/cli-core/tasks'
import {runnerImport} from 'vite'

import {SCRIPT_BINDINGS_REQUEST, type ScriptBindingsResponse} from './scriptBindings.js'

const scriptPath = process.argv[2]
const scriptArguments = process.argv.slice(3)

if (!scriptPath) {
  throw new Error('No script path provided')
}

// Make process.argv match direct Node script execution rather than exposing this worker.
process.argv = [process.argv[0], scriptPath, ...scriptArguments]

// Reserve the child process channel for the runner. User scripts normally run without it.
const sendBindingRequest = process.send?.bind(process)
if (sendBindingRequest) delete process.send

async function requestBindings() {
  const response = once(process, 'message') as Promise<[ScriptBindingsResponse]>
  sendBindingRequest?.(SCRIPT_BINDINGS_REQUEST)
  const [message] = await response
  process.disconnect?.()
  if ('error' in message) throw new Error(message.error)
  return message.bindings
}

let bindings: ReturnType<typeof requestBindings> | undefined

// Vite's module runner evaluates modules as ESM, which makes `require` calls in CommonJS scripts
// fail with ERR_AMBIGUOUS_MODULE_SYNTAX. Node loads `.cjs` files natively.
await (extname(scriptPath) === '.cjs'
  ? doImport(scriptPath)
  : runnerImport(scriptPath, {
      logLevel: 'error',
      ...(sendBindingRequest
        ? {
            plugins: [
              sanityResourceBindingsPlugin({
                resolveBindings: () => (bindings ??= requestBindings()),
              }),
            ],
          }
        : {}),
      resolve: {
        ...(sendBindingRequest
          ? {noExternal: ['@sanity/blueprints', '@sanity/resource-bindings']}
          : {}),
        tsconfigPaths: true,
      },
      root: process.env.SANITY_BASE_PATH || process.cwd(),
    }))
