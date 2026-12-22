import {AsyncLocalStorage} from 'node:async_hooks'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {setTimeout} from 'node:timers/promises'
import {
  MessageChannel,
  MessagePort,
  parentPort,
  receiveMessageOnPort,
  type Worker,
} from 'node:worker_threads'

import {type ResourceBinding} from './resourceBindingsPlugin.js'

const BINDING_CHANNEL_ENV = 'STUDIO_WORKER_BINDING_CHANNEL'
const BINDING_CHANNEL_TIMEOUT_MS = 1000
const BINDING_CHANNEL_POLL_INTERVAL_MS = 10
const bindingResolver = new AsyncLocalStorage<{
  resolveBindings: () => Promise<ResourceBinding[]>
  studioRoot: string
}>()

type BindingResponse = {bindings: ResourceBinding[]} | {error: string}

/**
 * Supplies a resolver to Studio workers started by this operation. The resolver
 * runs in the parent so it can reuse the command's authentication and Stack lookup.
 * @internal
 */
export function withStudioWorkerBindings<T>(
  studioRoot: string,
  resolveBindings: () => Promise<ResourceBinding[]>,
  run: () => T,
): T {
  return bindingResolver.run({resolveBindings, studioRoot: resolve(studioRoot)}, run)
}

export function getStudioWorkerBindingOptions(studioRoot: string) {
  const resolver = bindingResolver.getStore()
  if (!resolver || resolver.studioRoot !== resolve(studioRoot)) return {}

  return {
    env: {[BINDING_CHANNEL_ENV]: '1'},
    onStart: (worker: Worker) => connectBindingResolver(worker, resolver.resolveBindings),
  }
}

function connectBindingResolver(worker: Worker, resolveBindings: () => Promise<ResourceBinding[]>) {
  const {port1, port2} = new MessageChannel()
  port1.on('message', async () => {
    try {
      port1.postMessage({bindings: await resolveBindings()} satisfies BindingResponse)
      port1.close()
    } catch (error) {
      port1.postMessage({
        error: error instanceof Error ? error.message : String(error),
      } satisfies BindingResponse)
    }
  })
  port1.unref()
  worker.postMessage(port2, [port2])
}

export async function getStudioWorkerBindingResolver() {
  if (process.env[BINDING_CHANNEL_ENV] !== '1' || !parentPort) return

  // Read only the first message. Starting parentPort here would drop caller messages
  // that arrive before the task registers its own listener.
  const deadline = performance.now() + BINDING_CHANNEL_TIMEOUT_MS
  let startup = receiveMessageOnPort(parentPort)
  while (!startup) {
    if (performance.now() >= deadline) {
      throw new Error('Timed out waiting for the Studio worker binding channel')
    }
    await setTimeout(BINDING_CHANNEL_POLL_INTERVAL_MS)
    startup = receiveMessageOnPort(parentPort)
  }
  const port: unknown = startup.message
  if (!(port instanceof MessagePort)) {
    throw new TypeError('Expected a Studio worker binding port from the parent')
  }
  port.unref()
  let result: Promise<ResourceBinding[]> | undefined
  return () => {
    result ??= requestBindings(port).catch((error: unknown) => {
      result = undefined
      throw error
    })
    return result
  }
}

async function requestBindings(port: MessagePort): Promise<ResourceBinding[]> {
  port.ref()
  const response = once(port, 'message') as Promise<[BindingResponse]>
  port.postMessage(null)
  const [message] = await response
  if ('error' in message) {
    port.unref()
    throw new Error(message.error)
  }
  port.close()
  return message.bindings
}
