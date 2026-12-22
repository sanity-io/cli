import {mkdir, mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {createServer, createServerModuleRunner, type Plugin} from 'vite'
import {afterEach, describe, expect, onTestFinished, test, vi} from 'vitest'

import {
  RESOURCE_BINDINGS_ENV,
  RESOURCE_BINDINGS_ERROR_ENV,
  type ResourceBinding,
  resourceBindingsPluginFromEnv,
  sanityResourceBindingsPlugin,
} from '../resourceBindingsPlugin.js'

const BINDINGS: ResourceBinding[] = [
  {id: 'abcd1234', name: 'demo-project', type: 'sanity.project'},
  {id: 'abcd1234:production', name: 'demo-dataset', type: 'sanity.project.dataset'},
]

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
      if (source in modules) return source
      if (source === 'virtual:studio-config') return '\0studio-config'
      if (source === '@sanity/blueprints/discovery') return '\0discovery-stub'
      return null
    },
  }
}

async function loadConfig(plugin: Plugin, code = STUDIO_CONFIG) {
  return loadModule([plugin, virtualStudio(code)], import.meta.dirname, 'virtual:studio-config')
}

async function loadModule(plugins: Plugin[], root: string, id: string) {
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    optimizeDeps: {noDiscovery: true},
    plugins,
    root,
    server: {hmr: false, watch: null},
    ssr: {noExternal: true},
  })
  try {
    const runner = createServerModuleRunner(server.environments.ssr, {hmr: false})
    const mod = await runner.import(id)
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
    const config = await loadConfig(sanityResourceBindingsPlugin({resolveBindings}))

    expect(config).toStrictEqual({
      dataset: 'production',
      projectId: 'abcd1234',
      viaNamespace: 'production',
    })
    expect(resolveBindings).toHaveBeenCalledTimes(1)
  })

  test('does not read the bindings when nothing imports discovery', async () => {
    const resolveBindings = vi.fn().mockResolvedValue(BINDINGS)
    const config = await loadConfig(
      sanityResourceBindingsPlugin({resolveBindings}),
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
    const plugin = sanityResourceBindingsPlugin({resolveBindings})
    const load = plugin.load as (id: string) => Promise<string | null>

    await expect(load('\0sanity-resource-bindings:@sanity/blueprints/discovery')).rejects.toThrow(
      'Stack st-1 has not been deployed yet',
    )
    await expect(
      load('\0sanity-resource-bindings:@sanity/blueprints/discovery'),
    ).resolves.toContain('abcd1234:production')
    expect(resolveBindings).toHaveBeenCalledTimes(2)
  })

  test('leaves an unresolvable discovery import to fail as it would without the plugin', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'resource-bindings-plugin-'))
    onTestFinished(() => rm(root, {force: true, recursive: true}))
    await writeFile(path.join(root, 'sanity.config.js'), STUDIO_CONFIG)
    const resolveBindings = vi.fn().mockResolvedValue(BINDINGS)

    await expect(
      loadModule([sanityResourceBindingsPlugin({resolveBindings})], root, './sanity.config.js'),
    ).rejects.toThrow(/@sanity\/blueprints\/discovery/)
    expect(resolveBindings).not.toHaveBeenCalled()
  })

  test.each([
    {
      case: 'the deprecated @sanity/resource-bindings',
      index: `export * from '@sanity/blueprints/discovery'`,
      name: '@sanity/resource-bindings',
    },
    {
      case: 'a shared package',
      index: `import {resources} from '@sanity/blueprints/discovery'
export {resources}`,
      name: '@acme/shared',
    },
  ])('resolves discovery from $case when only it depends on @sanity/blueprints', async (pkg) => {
    // A strict layout, as with pnpm: the studio itself can't resolve @sanity/blueprints
    const root = await mkdtemp(path.join(tmpdir(), 'resource-bindings-plugin-'))
    onTestFinished(() => rm(root, {force: true, recursive: true}))
    const writeModule = async (file: string, source: string) => {
      await mkdir(path.dirname(path.join(root, file)), {recursive: true})
      await writeFile(path.join(root, file), source)
    }
    const pkgDir = `node_modules/${pkg.name}`
    await writeModule(
      `${pkgDir}/package.json`,
      JSON.stringify({exports: './index.js', name: pkg.name, type: 'module'}),
    )
    await writeModule(`${pkgDir}/index.js`, pkg.index)
    await writeModule(
      `${pkgDir}/node_modules/@sanity/blueprints/package.json`,
      JSON.stringify({
        exports: {'./discovery': './discovery.js'},
        name: '@sanity/blueprints',
        type: 'module',
      }),
    )
    await writeModule(`${pkgDir}/node_modules/@sanity/blueprints/discovery.js`, DISCOVERY_STUB)
    await writeModule(
      'sanity.config.js',
      `import {resources} from '${pkg.name}'
export default {projectId: resources.project('demo-project')}`,
    )

    const config = await loadModule(
      [sanityResourceBindingsPlugin({resolveBindings: async () => BINDINGS})],
      root,
      './sanity.config.js',
    )

    expect(config).toStrictEqual({projectId: 'abcd1234'})
  })
})

describe('resourceBindingsPluginFromEnv', () => {
  test('adds no plugin when sanity dev resolved nothing, as in deploys', () => {
    expect(resourceBindingsPluginFromEnv({})).toStrictEqual([])
  })

  test('feeds the studio config the bindings from the environment', async () => {
    const [plugin] = resourceBindingsPluginFromEnv({
      [RESOURCE_BINDINGS_ENV]: JSON.stringify(BINDINGS),
    })

    await expect(loadConfig(plugin)).resolves.toStrictEqual({
      dataset: 'production',
      projectId: 'abcd1234',
      viaNamespace: 'production',
    })
  })

  test('fails the discovery import with the error from the environment', async () => {
    const [plugin] = resourceBindingsPluginFromEnv({
      [RESOURCE_BINDINGS_ERROR_ENV]: "Stack st-1 hasn't been deployed yet",
    })

    await expect(loadConfig(plugin)).rejects.toThrow("Stack st-1 hasn't been deployed yet")
  })

  test('leaves a config that does not import discovery alone when resolving failed', async () => {
    const [plugin] = resourceBindingsPluginFromEnv({
      [RESOURCE_BINDINGS_ERROR_ENV]: 'not logged in',
    })

    await expect(
      loadConfig(plugin, `export default {projectId: 'literal'}`),
    ).resolves.toStrictEqual({projectId: 'literal'})
  })
})
