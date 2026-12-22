import {AsyncLocalStorage} from 'node:async_hooks'
import {once} from 'node:events'
import {resolve} from 'node:path'
import {setImmediate} from 'node:timers/promises'
import {
  MessageChannel,
  type MessagePort,
  parentPort,
  receiveMessageOnPort,
  type Worker,
} from 'node:worker_threads'

import {type ResourceBinding} from './resourceBindingsPlugin.js'

const BINDING_CHANNEL_ENV = 'STUDIO_WORKER_BINDING_CHANNEL'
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
  let startup = receiveMessageOnPort(parentPort)
  while (!startup) {
    await setImmediate()
    startup = receiveMessageOnPort(parentPort)
  }
  const port = startup.message as MessagePort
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
