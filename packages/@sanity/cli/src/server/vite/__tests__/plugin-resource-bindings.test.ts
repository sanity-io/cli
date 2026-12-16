import {type DeployedResource, type DeployedStack, StackReadError} from '@sanity/blueprints/resolve'
import {createServer, createServerModuleRunner, type Plugin} from 'vite'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getDeployedStack} from '../../../services/blueprints.js'
import {getCheckoutBlueprint} from '../../../util/checkoutBlueprint.js'
import {
  readResourceBindings,
  type ResourceBinding,
  sanityResourceBindingsPlugin,
} from '../plugin-resource-bindings.js'

vi.mock('../../../services/blueprints.js', () => ({getDeployedStack: vi.fn()}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint: vi.fn()}))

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

const STUDIO_CONFIG = `
import {resources} from '@sanity/blueprints/discovery'
import * as discovery from '@sanity/blueprints/discovery'
const name = 'demo-dataset'
export default {
  projectId: resources.project('demo-project'),
  dataset: resources.dataset(name),
  viaNamespace: discovery.resources.dataset('demo-dataset'),
}
`

// Stands in for `@sanity/blueprints/discovery`: the lookups read the global when called
const DISCOVERY_STUB = `
const lookup = (type, prefixed) => (name) => {
  const bindings = globalThis.__SANITY_RESOURCE_BINDINGS__
  if (!Array.isArray(bindings)) throw new Error('no resource discovery data here')
  const found = bindings.find((binding) => binding.type === type && binding.name === name)
  if (!found) throw new Error(\`Can't find \${name}\`)
  return prefixed ? found.id.slice(found.id.indexOf(':') + 1) : found.id
}
export const resources = {
  dataset: lookup('sanity.project.dataset', true),
  project: lookup('sanity.project', false),
}
`

function virtualStudio(configCode: string): Plugin {
  const modules: Record<string, string> = {
    '\0discovery-stub': DISCOVERY_STUB,
    '\0studio-config': configCode,
  }
  return {
    enforce: 'pre',
    load: (id) => modules[id] ?? null,
    name: 'test-virtual-studio',
    resolveId(source) {
      if (source === 'virtual:studio-config') return '\0studio-config'
      if (source === '@sanity/blueprints/discovery') return '\0discovery-stub'
      return null
    },
  }
}

async function loadConfig(plugin: Plugin, code = STUDIO_CONFIG) {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    optimizeDeps: {noDiscovery: true},
    plugins: [plugin, virtualStudio(code)],
    root: import.meta.dirname,
    server: {hmr: false, watch: null},
    ssr: {noExternal: true},
  })
  try {
    const runner = createServerModuleRunner(server.environments.ssr, {hmr: false})
    const mod = await runner.import('virtual:studio-config')
    return mod.default
  } finally {
    Reflect.deleteProperty(globalThis, '__SANITY_RESOURCE_BINDINGS__')
    await server.close()
  }
}

afterEach(() => {
  vi.resetAllMocks()
})

describe('sanityResourceBindingsPlugin', () => {
  test('sets the bindings before the studio config calls the lookups', async () => {
    const resolveBindings = vi.fn().mockResolvedValue(BINDINGS)
    const config = await loadConfig(
      sanityResourceBindingsPlugin({resolveBindings, workDir: '/studio'}),
    )

    expect(config).toStrictEqual({
      dataset: 'production',
      projectId: 'abcd1234',
      viaNamespace: 'production',
    })
    expect(resolveBindings).toHaveBeenCalledTimes(1)
    expect(resolveBindings).toHaveBeenCalledWith('/studio')
  })

  test('does not read the bindings when nothing imports discovery', async () => {
    const resolveBindings = vi.fn().mockResolvedValue(BINDINGS)
    const config = await loadConfig(
      sanityResourceBindingsPlugin({resolveBindings, workDir: '/studio'}),
      `export default {projectId: 'literal'}`,
    )

    expect(config).toStrictEqual({projectId: 'literal'})
    expect(resolveBindings).not.toHaveBeenCalled()
  })

  test('fails the import with the resolver error and retries on the next load', async () => {
    const resolveBindings = vi
      .fn()
      .mockRejectedValueOnce(new Error('Stack st-1 has not been deployed yet'))
      .mockResolvedValueOnce(BINDINGS)
    const plugin = sanityResourceBindingsPlugin({resolveBindings, workDir: '/studio'})
    const load = plugin.load as (id: string) => Promise<string | null>

    await expect(load('\0sanity-resource-bindings:@sanity/blueprints/discovery')).rejects.toThrow(
      'Stack st-1 has not been deployed yet',
    )
    await expect(
      load('\0sanity-resource-bindings:@sanity/blueprints/discovery'),
    ).resolves.toContain('abcd1234:production')
    expect(resolveBindings).toHaveBeenCalledTimes(2)
  })

  test('leaves other imports and its own re-export alone', () => {
    const plugin = sanityResourceBindingsPlugin({workDir: '/studio'})
    const resolveId = plugin.resolveId as (source: string, importer?: string) => string | null

    expect(resolveId('sanity', '/studio/sanity.config.ts')).toBeNull()
    expect(resolveId('@sanity/blueprints/discovery', '/studio/sanity.config.ts')).toBe(
      '\0sanity-resource-bindings:@sanity/blueprints/discovery',
    )
    expect(
      resolveId(
        '@sanity/blueprints/discovery',
        '\0sanity-resource-bindings:@sanity/blueprints/discovery',
      ),
    ).toBeNull()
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
