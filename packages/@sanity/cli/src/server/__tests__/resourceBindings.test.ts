import {type DeployedResource, type DeployedStack, StackReadError} from '@sanity/blueprints/resolve'
import {
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
} from '@sanity/cli-core/tasks'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../../services/blueprints.js'
import {getCheckoutBlueprint} from '../../util/checkoutBlueprint.js'
import {
  createResourceBindingsResolver,
  prepareResourceBindings,
  readResourceBindings,
} from '../resourceBindings.js'

vi.mock('../../services/blueprints.js', () => ({getDeployedStack: vi.fn()}))
vi.mock('../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint: vi.fn()}))

const BINDINGS: ResourceBinding[] = [
  {id: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
  {id: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
]

function deployedStack(resources: Omit<DeployedResource, 'id'>[]): DeployedStack {
  return {
    id: 'st-1',
    name: 'demo',
    resources: resources.map((resource, index) => ({...resource, id: `res-${index}`})),
    scopeId: 'abcd1234',
    scopeType: 'project',
  }
}

afterEach(() => {
  vi.resetAllMocks()
  delete process.env[RESOURCE_BINDINGS_ENV]
  delete process.env[RESOURCE_BINDINGS_ERROR_ENV]
})

describe('createResourceBindingsResolver', () => {
  test('reads once and hands the bindings to later studio workers', async () => {
    const read = vi.fn().mockResolvedValue(BINDINGS)
    const resolve = createResourceBindingsResolver('/studio', read)

    await expect(resolve()).resolves.toStrictEqual(BINDINGS)
    await expect(resolve()).resolves.toStrictEqual(BINDINGS)

    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('/studio')
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toStrictEqual(BINDINGS)
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBeUndefined()
  })

  test('hands the error to later studio workers and retries on the next call', async () => {
    const read = vi
      .fn()
      .mockRejectedValueOnce(new Error('not deployed'))
      .mockResolvedValueOnce(BINDINGS)
    const resolve = createResourceBindingsResolver('/studio', read)

    await expect(resolve()).rejects.toThrow('not deployed')
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBe('not deployed')
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBeUndefined()

    await expect(resolve()).resolves.toStrictEqual(BINDINGS)
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toBeUndefined()
    expect(process.env[RESOURCE_BINDINGS_ENV]).toBe(JSON.stringify(BINDINGS))
    expect(read).toHaveBeenCalledTimes(2)
  })
})

describe('prepareResourceBindings', () => {
  test('hands the bindings to studio workers before returning the plugin', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue({
      directory: '/repo',
      scopeId: 'abcd1234',
      scopeType: 'project',
      stackId: 'st-1',
    })
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([
        {externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
        {externalId: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
      ]),
    )

    const plugin = await prepareResourceBindings('/repo/studio')

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(JSON.parse(process.env[RESOURCE_BINDINGS_ENV] ?? '')).toStrictEqual(BINDINGS)
  })

  test('still returns the plugin when the Stack cannot be read', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(undefined)

    const plugin = await prepareResourceBindings('/repo/studio')

    expect(plugin.name).toBe('sanity/resource-bindings')
    expect(process.env[RESOURCE_BINDINGS_ERROR_ENV]).toMatch(/No Stack is linked/)
  })
})

describe('readResourceBindings', () => {
  const link = {
    directory: '/repo',
    scopeId: 'abcd1234',
    scopeType: 'project' as const,
    stackId: 'st-1',
  }

  test('returns the deployed resources that have an external ID', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([
        {externalId: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
        {externalId: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
        {name: 'pending', type: 'sanity.project.cors'},
      ]),
    )

    await expect(readResourceBindings('/repo/studio')).resolves.toStrictEqual(BINDINGS)
    expect(getDeployedStack).toHaveBeenCalledWith({
      scopeId: 'abcd1234',
      scopeType: 'project',
      stackId: 'st-1',
    })
  })

  test('says a deploy is needed when no resource has an ID', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockResolvedValue(
      deployedStack([{name: 'demo-project', type: 'sanity.project'}]),
    )

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      /Stack st-1 hasn't been deployed yet[\s\S]*sanity blueprints deploy/,
    )
  })

  test('says how to link a Stack when there is none', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(undefined)

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      /No Stack is linked to \/repo\/studio/,
    )
    expect(getDeployedStack).not.toHaveBeenCalled()
  })

  test('says how to fix an incomplete Stack link', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue({incompleteLink: true})

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      /sanity blueprints config --edit/,
    )
  })

  test.each([
    [401, "Your login wasn't accepted"],
    [403, "You don't have access to Stack st-1"],
    [404, "Stack st-1 wasn't found"],
    [503, "Stack st-1 couldn't be read (503)"],
  ])('explains a %i from the Stack API', async (status, message) => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockRejectedValue(new StackReadError('st-1', status, 'failed'))

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(message)
  })

  test('passes other errors through', async () => {
    vi.mocked(getCheckoutBlueprint).mockReturnValue(link)
    vi.mocked(getDeployedStack).mockRejectedValue(
      new Error('You must login first - run "sanity login"'),
    )

    await expect(readResourceBindings('/repo/studio')).rejects.toThrow(
      'You must login first - run "sanity login"',
    )
  })
})
