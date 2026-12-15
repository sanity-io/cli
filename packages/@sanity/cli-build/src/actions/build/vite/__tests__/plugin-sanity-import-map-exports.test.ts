import {type Environment} from 'vite'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {sanityImportMapExports} from '../plugin-sanity-import-map-exports.js'

const mockCollectExports = vi.hoisted(() => vi.fn())
const mockResolveInstalled = vi.hoisted(() => vi.fn())
const mockCreateIdResolver = vi.hoisted(() => vi.fn(() => mockResolveInstalled))

vi.mock(import('@sanity/workbench-cli/build'), () => ({collectExports: mockCollectExports}))
vi.mock(import('vite'), () => ({createIdResolver: mockCreateIdResolver as never}))

const imports = {
  '@sanity/vision': 'https://cdn.example/vision',
  sanity: 'https://cdn.example/sanity',
  'sanity/': 'https://cdn.example/sanity/',
}
const environment = {config: {root: '/studio'}, name: 'client'}

type ResolveIdHook = {
  filter: {id: RegExp[]}
  handler: (
    this: unknown,
    source: string,
    importer: string | undefined,
    options: {kind: string},
  ) => Promise<string | null>
  order: string
}

function setup() {
  const plugin = sanityImportMapExports({imports})
  const resolveId = plugin.resolveId as unknown as ResolveIdHook
  const load = plugin.load as (this: unknown, id: string) => Promise<string | null>
  const codeByModule = new Map<string, string>()
  const context = {
    environment,
    getModuleInfo: (id: string) => ({code: codeByModule.get(id) ?? null}),
  }
  return {
    filter: (source: string) => resolveId.filter.id.some((pattern) => pattern.test(source)),
    load: (id: string) => load.call(context, id),
    plugin,
    resolve: (
      source: string,
      importer: string | undefined,
      code = '',
      kind = 'import-statement',
    ) => {
      if (importer) codeByModule.set(importer, code)
      return resolveId.handler.call(context, source, importer, {kind})
    },
    resolveId,
  }
}

describe('sanityImportMapExports', () => {
  beforeEach(() => {
    mockResolveInstalled.mockImplementation(
      async (_environment: unknown, source: string) =>
        `/studio/node_modules/${source === 'sanity' ? 'sanity/index' : source}.js`,
    )
    mockCollectExports.mockResolvedValue(['definePlugin', 'default'])
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('resolves ahead of the externals in builds of the client environment', () => {
    const {plugin, resolveId} = setup()
    const applyToEnvironment = plugin.applyToEnvironment as (environment: Environment) => boolean

    expect(plugin.apply).toBe('build')
    expect(applyToEnvironment({name: 'client'} as Environment)).toBe(true)
    expect(applyToEnvironment({name: 'federation'} as Environment)).toBe(false)
    expect(resolveId.order).toBe('pre')
  })

  test('only resolves the specifiers of the import map', () => {
    const {filter} = setup()

    for (const source of ['sanity', 'sanity/structure', '@sanity/vision']) {
      expect(filter(source)).toBe(true)
    }
    for (const source of [
      'sanity/',
      'sanity-plugin-media',
      '@sanity/vision/x',
      '@sanity/ui',
      'react',
    ]) {
      expect(filter(source)).toBe(false)
    }
  })

  test('resolves a static import to the installed entry, and loads it as a re-export of its names from the external specifier', async () => {
    const {load, resolve} = setup()

    const id = await resolve(
      'sanity/structure',
      '/studio/plugin.ts',
      `import {structureTool} from 'sanity/structure'`,
    )

    expect(id).toBe('/studio/node_modules/sanity/structure.js')
    expect(mockCreateIdResolver).toHaveBeenCalledWith(environment.config)
    expect(mockResolveInstalled).toHaveBeenCalledWith(
      environment,
      'sanity/structure',
      '/studio/plugin.ts',
    )
    expect(await load(id!)).toBe('export {"definePlugin", "default"} from "sanity/structure"')
    expect(mockCollectExports).toHaveBeenCalledWith({resolve: expect.any(Function)}, id)
    expect(await load('/studio/plugin.ts')).toBeNull()

    await resolve('sanity', '/studio/other.ts', `import {definePlugin} from "sanity"`)
    expect(mockCreateIdResolver).toHaveBeenCalledTimes(1)
  })

  test('follows `export *` in the installed entry through the installed packages, not the externals', async () => {
    const {load, resolve} = setup()
    const id = await resolve('sanity', '/studio/plugin.ts', `import {definePlugin} from 'sanity'`)
    await load(id!)
    const [{resolve: resolveReexport}] = mockCollectExports.mock.calls[0] as [
      {resolve: (source: string, importer: string) => Promise<{id: string} | null>},
    ]

    expect(await resolveReexport('@sanity/vision', id!)).toEqual({
      id: '/studio/node_modules/@sanity/vision.js',
    })
    expect(mockResolveInstalled).toHaveBeenLastCalledWith(environment, '@sanity/vision', id)
    mockResolveInstalled.mockResolvedValueOnce(undefined)
    expect(await resolveReexport('missing', id!)).toBeNull()
  })

  test('leaves the re-exporting module, dynamic imports, requires and entries to the externals', async () => {
    const {resolve} = setup()
    const id = await resolve('sanity', '/studio/plugin.ts', `import {definePlugin} from 'sanity'`)
    mockResolveInstalled.mockClear()

    expect(await resolve('sanity', id!)).toBeNull()
    expect(
      await resolve('sanity/presentation', '/studio/plugin.ts', '', 'dynamic-import'),
    ).toBeNull()
    expect(await resolve('sanity', '/studio/plugin.cjs', '', 'require-call')).toBeNull()
    expect(await resolve('sanity', undefined)).toBeNull()
    expect(mockResolveInstalled).not.toHaveBeenCalled()
  })

  test.each([
    `import * as router from "sanity/router"`,
    `import Default, * as router from 'sanity/router'`,
    'import*as r from"sanity/router"',
    `export * from 'sanity/router'`,
    `export * as router from 'sanity/router'`,
  ])('leaves the external to a module that takes the whole entry: %s', async (code) => {
    const {resolve} = setup()

    expect(await resolve('sanity/router', '/studio/plugin.ts', code)).toBeNull()
    expect(
      await resolve('sanity', '/studio/plugin.ts', `${code}\nimport {definePlugin} from 'sanity'`),
    ).toBe('/studio/node_modules/sanity/index.js')
  })

  test('leaves a specifier the installed packages do not resolve to the externals', async () => {
    mockResolveInstalled.mockResolvedValue(undefined)
    const {resolve} = setup()

    expect(await resolve('sanity/not-installed', '/studio/plugin.ts')).toBeNull()
  })
})
