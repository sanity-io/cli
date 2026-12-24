import {
  MessageChannel,
  type MessagePort,
  receiveMessageOnPort,
  type Worker,
} from 'node:worker_threads'

import {afterEach, expect, test, vi} from 'vitest'

import {
  getStudioWorkerBindingOptions,
  getStudioWorkerBindingResolver,
  withStudioWorkerBindings,
} from '../studioWorkerBindings.js'

const workerState = vi.hoisted(() => ({parentPort: null as MessagePort | null}))

vi.mock('node:worker_threads', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:worker_threads')>()),
  get parentPort() {
    return workerState.parentPort
  },
}))

const channelEnv = 'STUDIO_WORKER_BINDING_CHANNEL'
const studioRoot = '/studio'

afterEach(() => {
  workerState.parentPort = null
  vi.unstubAllEnvs()
})

test('starts workers without a binding channel when no resolver is in scope', () => {
  expect(getStudioWorkerBindingOptions(studioRoot)).toEqual({})
})

test('does not install the resolver for a worker in a different Studio', () => {
  expect(
    withStudioWorkerBindings(studioRoot, vi.fn(), () => getStudioWorkerBindingOptions('/other')),
  ).toEqual({})
})

test('skips binding setup in a worker without the channel enabled', async () => {
  const {port1, port2} = new MessageChannel()
  workerState.parentPort = port2
  vi.stubEnv(channelEnv, undefined)

  try {
    await expect(getStudioWorkerBindingResolver()).resolves.toBeUndefined()
  } finally {
    port1.close()
    port2.close()
  }
})

test('skips binding setup outside a worker even when the channel is enabled', async () => {
  vi.stubEnv(channelEnv, '1')

  await expect(getStudioWorkerBindingResolver()).resolves.toBeUndefined()
})

test('times out when the parent does not send the binding port', async () => {
  vi.stubEnv(channelEnv, '1')
  vi.useFakeTimers({toFake: ['performance']})
  const {port1, port2} = new MessageChannel()
  workerState.parentPort = port2

  try {
    const resolver = getStudioWorkerBindingResolver()
    vi.advanceTimersByTime(1000)
    await expect(resolver).rejects.toThrow(
      'Timed out waiting for the Studio worker binding channel',
    )
  } finally {
    port1.close()
    port2.close()
    vi.useRealTimers()
  }
})

test('reports a startup message without a binding port', async () => {
  vi.stubEnv(channelEnv, '1')
  const {port1: parent, port2: child} = new MessageChannel()
  workerState.parentPort = child

  try {
    parent.postMessage('early task input')

    await expect(getStudioWorkerBindingResolver()).rejects.toThrow(
      'Expected a Studio worker binding port from the parent',
    )
  } finally {
    parent.close()
    child.close()
  }
})

test('requests bindings lazily and reuses the response for the same worker', async () => {
  const bindings = [{id: 'abcd1234', name: 'content', type: 'sanity.project'}]
  const resolveBindings = vi.fn().mockResolvedValue(bindings)
  const resolveInWorker = await startBindingChannel(resolveBindings)

  expect(resolveBindings).not.toHaveBeenCalled()
  const pending = resolveInWorker()
  expect(resolveInWorker()).toBe(pending)
  await expect(pending).resolves.toEqual(bindings)
  expect(resolveBindings).toHaveBeenCalledExactlyOnceWith()
})

test('retries a failed lookup and shares the successful response', async () => {
  const bindings = [{id: 'abcd1234', name: 'content', type: 'sanity.project'}]
  const resolveBindings = vi.fn().mockRejectedValueOnce(new Error('Temporary error'))
  resolveBindings.mockResolvedValue(bindings)
  const resolveInWorker = await startBindingChannel(resolveBindings)

  await expect(resolveInWorker()).rejects.toThrow('Temporary error')
  const retry = resolveInWorker()
  expect(resolveInWorker()).toBe(retry)
  await expect(retry).resolves.toEqual(bindings)
  await expect(resolveInWorker()).resolves.toEqual(bindings)
  expect(resolveBindings).toHaveBeenCalledTimes(2)
})

test('leaves early caller messages queued for the Studio task', async () => {
  vi.stubEnv(channelEnv, '1')
  const {port1: parent, port2: child} = new MessageChannel()
  const {port1: resolver, port2: workerResolver} = new MessageChannel()
  workerState.parentPort = child

  try {
    parent.postMessage(workerResolver, [workerResolver])
    parent.postMessage('early task input')

    expect(await getStudioWorkerBindingResolver()).toBeTypeOf('function')
    expect(receiveMessageOnPort(child)).toEqual({message: 'early task input'})
  } finally {
    parent.close()
    child.close()
    resolver.close()
  }
})

test.each([new Error('No Stack is linked'), 'No Stack is linked'])(
  'forwards a resolver rejection over the port (%s)',
  async (error) => {
    const resolveBindings = vi.fn().mockRejectedValue(error)
    const resolveInWorker = await startBindingChannel(resolveBindings)

    await expect(resolveInWorker()).rejects.toThrow('No Stack is linked')
  },
)

async function startBindingChannel(
  resolveBindings: Parameters<typeof withStudioWorkerBindings>[1],
) {
  const options = withStudioWorkerBindings(studioRoot, resolveBindings, () =>
    getStudioWorkerBindingOptions(studioRoot),
  )
  expect(options.env).toEqual({[channelEnv]: '1'})
  vi.stubEnv(channelEnv, options.env?.[channelEnv])

  const {port1, port2} = new MessageChannel()
  workerState.parentPort = port2
  const worker = {
    postMessage: port1.postMessage.bind(port1),
  } as Worker

  try {
    const pendingResolver = getStudioWorkerBindingResolver()
    options.onStart?.(worker)
    const resolveInWorker = await pendingResolver
    if (!resolveInWorker) throw new Error('Expected a worker binding resolver')
    return resolveInWorker
  } finally {
    port1.close()
    port2.close()
  }
}
