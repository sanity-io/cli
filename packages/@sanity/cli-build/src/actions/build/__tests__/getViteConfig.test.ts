import {join} from 'node:path'

import * as configMocks from '@sanity/cli-test/mocks/cli-core/config'
import {convertToSystemPath} from '@sanity/cli-test/paths'
import {Features} from 'lightningcss'
import {type ConfigEnv, type InlineConfig, type Plugin} from 'vite'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {SANITY_CACHE_DIR} from '../../../constants.js'
import {
  extendViteConfigWithUserConfig,
  finalizeViteConfig,
  getViteConfig,
} from '../getViteConfig.js'
import {sanityImportMapExports} from '../vite/plugin-sanity-import-map-exports.js'
import {sanityVendorChunks} from '../vite/plugin-sanity-vendor-chunks.js'

const mockExtractSchemaPlugin = vi.hoisted(() => vi.fn())
const mockWorkbenchVitePlugins = vi.hoisted(() => vi.fn())
const mockWorkbenchOptimizeDeps = vi.hoisted(() => vi.fn())
const mockFaviconsPlugin = vi.hoisted(() => vi.fn())
const mockFaviconsPath = vi.hoisted(() => vi.fn())
const mockNormalizeBasePaths = vi.hoisted(() => vi.fn())
const mockGetStudioBrowserTarget = vi.hoisted(() => vi.fn())

// Mock all dependencies
vi.mock('@rolldown/plugin-babel', () => ({
  default: vi.fn(() => ({name: 'babel-plugin'})),
}))

vi.mock('@sanity/cli-core/config', () => import('@sanity/cli-test/mocks/cli-core/config'))

vi.mock('@sanity/cli-core/telemetry', () => ({
  getCliTelemetry: vi.fn(),
}))

vi.mock('@sanity/workbench-cli/build', () => ({
  resourceBindingsChunkFileName: (name: string) =>
    name === 'sanity-resource-bindings' ? 'sanity-resource-bindings.js' : undefined,
  resourceBindingsCodeSplittingGroup: {
    name: 'sanity-resource-bindings',
    test: /sanity-resource-bindings/,
  },
  workbenchOptimizeDeps: mockWorkbenchOptimizeDeps,
  workbenchVitePlugins: mockWorkbenchVitePlugins,
}))

vi.mock('@vitejs/plugin-react', () => ({
  default: vi.fn(() => [{name: 'react-plugin'}]),
  reactCompilerPreset: vi.fn(() => ({name: 'react-compiler-preset'})),
}))

vi.mock('vite', async (importOriginal) => ({
  createLogger: (await importOriginal<typeof import('vite')>()).createLogger,
  mergeConfig: vi.fn((base: InlineConfig, override: InlineConfig) => ({...base, ...override})),
}))

vi.mock('../browserTargets.js', () => ({
  getStudioBrowserTarget: mockGetStudioBrowserTarget,
}))

vi.mock('../normalizeBasePath.js', () => ({
  normalizeBasePath: mockNormalizeBasePaths,
}))

vi.mock('../writeFavicons.js', () => ({
  getDefaultFaviconsPath: mockFaviconsPath,
}))

vi.mock('../vite/plugin-sanity-build-entries.js', () => ({
  sanityBuildEntries: vi.fn(() => ({name: 'sanity-build-entries'})),
}))

vi.mock('../vite/plugin-sanity-favicons.js', () => ({
  sanityFaviconsPlugin: mockFaviconsPlugin,
}))

vi.mock('../vite/plugin-sanity-runtime-rewrite.js', () => ({
  sanityRuntimeRewritePlugin: vi.fn(() => ({name: 'sanity-runtime-rewrite'})),
}))

vi.mock('../vite/plugin-sanity-vendor-chunks.js', () => ({
  sanityVendorChunks: vi.fn(() => ({name: 'sanity-vendor-chunks'})),
}))

vi.mock('../vite/plugin-sanity-import-map-exports.js', () => ({
  sanityImportMapExports: vi.fn(() => ({name: 'sanity/import-map-exports'})),
}))

vi.mock('../../schema/vite/plugin-schema-extraction.js', () => ({
  sanitySchemaExtractionPlugin: mockExtractSchemaPlugin,
}))

const mockTestCwd = convertToSystemPath('/test/cwd')
const mockSanityPath = convertToSystemPath('/mock/path/to/sanity')
const mockCustomOutput = convertToSystemPath('/custom/output')
const mockEntries = {
  relativeConfigLocation: '../../sanity.config.ts',
  relativeEntry: '../../src/App',
}

function getEnvironmentVariables() {
  return {}
}

describe('#getViteConfig', () => {
  beforeEach(() => {
    mockWorkbenchVitePlugins.mockResolvedValue({
      name: 'sanity/federation',
    })
    mockWorkbenchOptimizeDeps.mockReturnValue({
      entries: ['src/App.tsx'],
      include: ['react', 'react-dom/client'],
    })
    mockExtractSchemaPlugin.mockReturnValue({
      name: 'sanity/schema-extraction',
    })
    mockFaviconsPlugin.mockReturnValue({name: 'sanity-favicons'})
    mockFaviconsPath.mockResolvedValue(join(mockSanityPath, 'static', 'favicons'))
    mockNormalizeBasePaths.mockImplementation((path: string) =>
      `/${path}/`.replace(/^\/+/, '/').replace(/\/+$/, '/'),
    )
    configMocks.findProjectRoot.mockResolvedValue({path: '/some/path'})
    mockGetStudioBrowserTarget.mockResolvedValue(undefined)
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('should create basic vite config with default options', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables() {
        return {'process.env.STUDIO_VAR': '"studio-value"'}
      },
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(config).toMatchObject({
      base: '/',
      build: {
        outDir: join(mockTestCwd, 'dist'),
        sourcemap: true,
      },
      cacheDir: `${SANITY_CACHE_DIR}/vite`,
      configFile: false,
      css: {
        lightningcss: {
          exclude: Features.LightDark,
        },
      },
      envPrefix: 'SANITY_STUDIO_',
      logLevel: 'info',
      mode: 'development',
      root: mockTestCwd,
      server: {
        host: undefined,
        port: 3333,
        strictPort: true,
      },
    })

    expect(config.define).toMatchObject({
      __SANITY_STAGING__: false,
      'process.env.MODE': '"development"',
      'process.env.PKG_BUILD_VERSION': undefined,
      'process.env.SC_DISABLE_SPEEDY': '"false"',
      'process.env.STUDIO_VAR': '"studio-value"',
    })

    // Non-Sanity vars must NOT appear in define
    expect(config.define).not.toHaveProperty('process.env.PATH')
    expect(config.define).not.toHaveProperty('process.env.HOME')
    expect(config.define).not.toHaveProperty('process.env.NEXT_PUBLIC_API_URL')
    expect(config.define).not.toHaveProperty('process.env.VITE_CUSTOM_VAR')
    expect(config.define).not.toHaveProperty('process.env.APP_VAR')

    expect(config.plugins).toHaveLength(4)
    expect(config.resolve?.dedupe).toEqual(['react', 'react-dom', 'sanity', 'styled-components'])
  })

  test('should create vite config for app mode', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables() {
        return {'process.env.APP_VAR': '"app-value"'}
      },
      isApp: true,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(config.envPrefix).toBe('SANITY_APP_')
    expect(config.server?.strictPort).toBe(false)
    expect(config.define).toMatchObject({
      'process.env.APP_VAR': '"app-value"',
    })

    // Non-app vars must NOT appear in define
    expect(config.define).not.toHaveProperty('process.env.STUDIO_VAR')
    expect(config.define).not.toHaveProperty('process.env.PATH')
    expect(config.define).not.toHaveProperty('process.env.HOME')
    expect(config.define).not.toHaveProperty('process.env.NEXT_PUBLIC_API_URL')
    expect(config.define).not.toHaveProperty('process.env.VITE_CUSTOM_VAR')
  })

  test('should create production config with minification', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      minify: true,
      mode: 'production' as const,
      outputDir: mockCustomOutput,
      reactCompiler: undefined,
      sourceMap: false,
    }

    const config = await getViteConfig(options)

    expect(config.mode).toBe('production')
    expect(config.logLevel).toBe('silent')
    expect(config.build).toMatchObject({
      assetsDir: 'static',
      emptyOutDir: false,
      minify: 'oxc',
      outDir: mockCustomOutput,
      sourcemap: false,
    })

    expect(config.build?.rolldownOptions).toMatchObject({
      input: {
        sanity: join(mockTestCwd, '.sanity/runtime/app.js'),
      },
    })

    expect(config.build?.rolldownOptions).not.toHaveProperty('external')
  })

  test.each(['development', 'production'] as const)(
    'disables Lightning CSS light-dark polyfill in %s so Studio theme is not OS-driven',
    async (mode) => {
      const config = await getViteConfig({
        cwd: mockTestCwd,
        entries: mockEntries,
        getEnvironmentVariables,
        minify: mode === 'production',
        mode,
        reactCompiler: undefined,
      })

      expect(config.css).toEqual({
        lightningcss: {
          exclude: Features.LightDark,
        },
      })
    },
  )

  test('targets the browsers of sanity for a Studio v7 build', async () => {
    const target = ['chrome158', 'firefox161', 'ios27.0', 'safari27']
    mockGetStudioBrowserTarget.mockResolvedValue(target)

    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    expect(mockGetStudioBrowserTarget).toHaveBeenCalledWith(mockTestCwd)
    const plugin = config.plugins?.find(
      (p): p is Plugin =>
        !!p && typeof p === 'object' && 'name' in p && p.name === 'sanity/browser-targets',
    )
    const {handler} = plugin!.config as {handler: (config: InlineConfig) => InlineConfig | null}
    expect(handler({})).toEqual({build: {target}})
    expect(handler({build: {target: 'baseline-widely-available'}})).toBeNull()
  })

  test('leaves the config of a Studio v6 build unchanged', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    expect(config.build).not.toHaveProperty('target')
    expect(config.build).not.toHaveProperty('cssTarget')
    expect(config.plugins).not.toContainEqual(
      expect.objectContaining({name: 'sanity/browser-targets'}),
    )
  })

  test('omits the resource-bindings chunk when not a Blueprints build', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      minify: true,
      mode: 'production' as const,
      outputDir: mockCustomOutput,
      reactCompiler: undefined,
      sourceMap: false,
    })

    // Without autoUpdates or isBlueprints there is no bespoke output config, so
    // Rolldown never forces the bindings module into its own chunk.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const output = (config.build?.rolldownOptions as any)?.output
    expect(output?.codeSplitting).toBeUndefined()
    expect(output?.chunkFileNames).toBeUndefined()
  })

  test('forces the resource-bindings chunk on a Blueprints build', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      isBlueprints: true,
      minify: true,
      mode: 'production' as const,
      outputDir: mockCustomOutput,
      reactCompiler: undefined,
      sourceMap: false,
    })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const output = (config.build?.rolldownOptions as any)?.output
    expect(output?.codeSplitting?.groups).toEqual([
      {name: 'sanity-resource-bindings', test: /sanity-resource-bindings/},
    ])
    // The chunkFileNames fn keeps the bindings chunk unhashed at the root and
    // defers to the hashed default for everything else.
    expect(output?.chunkFileNames({name: 'sanity-resource-bindings'})).toBe(
      'sanity-resource-bindings.js',
    )
    expect(output?.chunkFileNames({name: 'vendor'})).toBe('static/[name]-[hash].js')
  })

  test('should create production config without minification', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      minify: false,
      mode: 'production' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(config.build?.minify).toBe(false)
  })

  test('should normalize base path correctly', async () => {
    const {normalizeBasePath} = await import('../normalizeBasePath.js')

    const options = {
      basePath: 'custom/path',
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    await getViteConfig(options)

    expect(normalizeBasePath).toHaveBeenCalledWith('custom/path')
  })

  test('should handle custom server options', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
      server: {
        host: '0.0.0.0',
        port: 8080,
      },
    }

    const config = await getViteConfig(options)

    expect(config.server).toMatchObject({
      host: '0.0.0.0',
      port: 8080,
      strictPort: true,
    })
  })

  test('should handle react compiler configuration', async () => {
    const {default: babel} = await import('@rolldown/plugin-babel')
    const {default: viteReact, reactCompilerPreset} = await import('@vitejs/plugin-react')

    const reactCompilerConfig = {
      target: '19' as const,
    }

    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: reactCompilerConfig,
    }

    await getViteConfig(options)

    expect(reactCompilerPreset).toHaveBeenCalledWith({
      target: '19',
    })
    expect(babel).toHaveBeenCalledWith({
      presets: [expect.objectContaining({name: 'react-compiler-preset'})],
    })
    // The babel transform leaves the react plugin's own compiler disabled
    expect(viteReact).toHaveBeenCalledWith()
  })

  test('should handle react compiler boolean configuration', async () => {
    const {default: babel} = await import('@rolldown/plugin-babel')
    const {default: viteReact, reactCompilerPreset} = await import('@vitejs/plugin-react')

    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: true,
    }

    await getViteConfig(options)

    expect(reactCompilerPreset).toHaveBeenCalledWith({})
    expect(babel).toHaveBeenCalledWith({
      presets: [expect.objectContaining({name: 'react-compiler-preset'})],
    })
    expect(viteReact).toHaveBeenCalledWith()
  })

  test('should strip the transform discriminator for the babel react compiler', async () => {
    const {reactCompilerPreset} = await import('@vitejs/plugin-react')

    await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: {target: '19', transform: 'babel'},
    })

    expect(reactCompilerPreset).toHaveBeenCalledWith({target: '19'})
  })

  test('should handle oxc react compiler configuration', async () => {
    const {default: babel} = await import('@rolldown/plugin-babel')
    const {default: viteReact, reactCompilerPreset} = await import('@vitejs/plugin-react')

    await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: {target: '19', transform: 'oxc'},
    })

    // The compiler runs inside the react plugin; the transform
    // discriminator is stripped and the babel pipeline is skipped entirely
    expect(viteReact).toHaveBeenCalledWith({compiler: {target: '19'}})
    expect(babel).not.toHaveBeenCalled()
    expect(reactCompilerPreset).not.toHaveBeenCalled()
  })

  test('should handle oxc react compiler configuration without options', async () => {
    const {default: babel} = await import('@rolldown/plugin-babel')
    const {default: viteReact} = await import('@vitejs/plugin-react')

    await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: {transform: 'oxc'},
    })

    expect(viteReact).toHaveBeenCalledWith({compiler: {}})
    expect(babel).not.toHaveBeenCalled()
  })

  test('should not enable any react compiler by default', async () => {
    const {default: babel} = await import('@rolldown/plugin-babel')
    const {default: viteReact, reactCompilerPreset} = await import('@vitejs/plugin-react')

    await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    })

    expect(viteReact).toHaveBeenCalledWith()
    expect(babel).not.toHaveBeenCalled()
    expect(reactCompilerPreset).not.toHaveBeenCalled()
  })

  test('should set staging flag when SANITY_INTERNAL_ENV is staging', async () => {
    vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')

    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(config.define?.__SANITY_STAGING__).toBe(true)
  })

  test('should not add vendor chunks when auto-updates are disabled', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    expect(sanityVendorChunks).not.toHaveBeenCalled()
    expect(sanityImportMapExports).not.toHaveBeenCalled()
    expect(config.build?.rolldownOptions?.input).toEqual({
      sanity: join(mockTestCwd, '.sanity/runtime/app.js'),
    })
  })

  test.each([
    {isWorkbenchApp: false, name: 'a studio'},
    {isWorkbenchApp: true, name: 'a workbench app'},
  ])(
    'links the imports of import-mapped packages in an auto-updating build of $name',
    async ({isWorkbenchApp}) => {
      const autoUpdates = {
        imports: {sanity: 'https://cdn.example/sanity', 'sanity/': 'https://cdn.example/sanity/'},
        vendor: {entries: {}, namesByChunkName: {}, specifiersByChunkName: {}},
      }

      const config = await getViteConfig({
        autoUpdates,
        cwd: mockTestCwd,
        entries: mockEntries,
        getEnvironmentVariables,
        isWorkbenchApp,
        mode: 'production' as const,
        reactCompiler: undefined,
      })

      const names = config.plugins?.map((plugin) => (plugin as Plugin).name)
      expect(sanityImportMapExports).toHaveBeenCalledWith(autoUpdates)
      expect(names).toContain('sanity/import-map-exports')
      // Its `resolveId` has to run ahead of the vendor chunks' `esmExternalRequirePlugin`
      expect(names?.indexOf('sanity/import-map-exports')).toBe(
        names!.indexOf('sanity-vendor-chunks') - 1,
      )
    },
  )

  test('should configure favicon plugin with correct paths', async () => {
    const options = {
      basePath: '/studio',
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    await getViteConfig(options)

    expect(mockFaviconsPlugin).toHaveBeenCalledWith({
      customFaviconsPath: join(mockTestCwd, 'static'),
      defaultFaviconsPath: join(mockSanityPath, 'static/favicons'),
      staticUrlPath: '/studio/static',
    })
  })

  test('should include schema extraction plugin when enabled', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
      schemaExtraction: {
        enabled: true,
        enforceRequiredFields: true,
        path: 'custom-schema.json',
        watchPatterns: ['custom/**/*.ts'],
        workspace: 'production',
      },
    }

    const config = await getViteConfig(options)

    const schemaPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/schema-extraction',
    )

    expect(mockExtractSchemaPlugin).toHaveBeenCalledWith(
      expect.objectContaining({
        additionalPatterns: ['custom/**/*.ts'],
        configPath: '/some/path',
        enforceRequiredFields: true,
        outputPath: 'custom-schema.json',
        workDir: mockTestCwd,
        workspaceName: 'production',
      }),
    )
    expect(schemaPlugin).toBeDefined()
  })

  test('sends schema extraction logs to the given logger', async () => {
    const logger = {} as Console

    await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      logger,
      mode: 'development',
      reactCompiler: undefined,
      schemaExtraction: {enabled: true, path: 'schema.json'},
    })

    expect(mockExtractSchemaPlugin).toHaveBeenCalledWith(expect.objectContaining({output: logger}))
  })

  test('should not include schema extraction plugin when disabled', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
      schemaExtraction: {
        enabled: false,
        path: 'schema.json',
      },
    }

    const config = await getViteConfig(options)

    const schemaPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/schema-extraction',
    )

    expect(mockExtractSchemaPlugin).not.toHaveBeenCalled()
    expect(schemaPlugin).toBeUndefined()
  })

  test('returns a config outside a project root when schema extraction is disabled', async () => {
    configMocks.findProjectRoot.mockRejectedValue(new Error('No project root found'))

    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production',
      reactCompiler: undefined,
    })

    expect(config.root).toBe(mockTestCwd)
  })

  test('should include additional plugins when provided', async () => {
    const options = {
      additionalPlugins: [
        {
          name: 'sanity/typegen',
        },
      ],
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    const typegenPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/typegen',
    )

    expect(typegenPlugin).toBeDefined()
  })

  test('should include additional plugins for workbench apps', async () => {
    const options = {
      additionalPlugins: [
        {
          name: 'sanity/typegen',
        },
      ],
      cwd: mockTestCwd,
      entries: {relativeConfigLocation: '../../sanity.config.ts', relativeEntry: '../../src/App'},
      getEnvironmentVariables,
      isWorkbenchApp: true,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    const typegenPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/typegen',
    )

    expect(typegenPlugin).toBeDefined()
  })

  test('should include federation plugin when enabled', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: {relativeConfigLocation: '../../sanity.config.ts', relativeEntry: '../../src/App'},
      getEnvironmentVariables,
      isWorkbenchApp: true,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    const federationPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/federation',
    )

    expect(mockWorkbenchVitePlugins).toHaveBeenCalledWith(
      expect.objectContaining({
        cwd: mockTestCwd,
        entries: {relativeConfigLocation: '../../sanity.config.ts', relativeEntry: '../../src/App'},
      }),
    )
    expect(federationPlugin).toBeDefined()
    // Workbench stacks the app server next to the workbench port, so it must
    // be able to drift even when the project is a studio.
    expect(config.server?.strictPort).toBe(false)
  })

  test('front-loads workbench exposes into optimizeDeps for the dev server', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      exposes: {views: [{name: 'panel', src: './src/Panel.tsx', surface: 'panel', title: 'Panel'}]},
      getEnvironmentVariables,
      isApp: true,
      isWorkbenchApp: true,
      mode: 'development' as const,
      reactCompiler: undefined,
    })

    // Runtime-relative entry/config resolve to absolute app sources; exposes pass
    // through so the helper can add each declared view/service/config source.
    expect(mockWorkbenchOptimizeDeps).toHaveBeenCalledWith({
      appSources: [join(mockTestCwd, 'src/App'), join(mockTestCwd, 'sanity.config.ts')],
      cwd: mockTestCwd,
      exposes: {views: [{name: 'panel', src: './src/Panel.tsx', surface: 'panel', title: 'Panel'}]},
    })
    expect(config.optimizeDeps).toEqual({
      entries: ['src/App.tsx'],
      include: ['react', 'react-dom/client'],
    })
  })

  test('does not set optimizeDeps for non-workbench apps', async () => {
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      isApp: true,
      isWorkbenchApp: false,
      mode: 'development' as const,
      reactCompiler: undefined,
    })

    expect(mockWorkbenchOptimizeDeps).not.toHaveBeenCalled()
    expect(config.optimizeDeps).toBeUndefined()
  })

  test('does not set optimizeDeps for workbench production builds', async () => {
    // `optimizeDeps` is a dev-server concern; Vite ignores it at build.
    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      isApp: true,
      isWorkbenchApp: true,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    expect(mockWorkbenchOptimizeDeps).not.toHaveBeenCalled()
    expect(config.optimizeDeps).toBeUndefined()
  })

  test('should not require a sanity config for workbench apps', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: {relativeConfigLocation: null, relativeEntry: '../../src/App'},
      getEnvironmentVariables,
      isApp: true,
      isWorkbenchApp: true,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(mockWorkbenchVitePlugins).toHaveBeenCalledWith(
      expect.objectContaining({
        entries: {relativeConfigLocation: null, relativeEntry: '../../src/App'},
        isApp: true,
      }),
    )
    expect(config.plugins).toContainEqual({name: 'sanity/federation'})
  })

  test('should not require a sanity config for non-workbench studios', async () => {
    // The legacy build path has a designed no-config fallback
    // (`noConfigEntryModule`), so it must keep working without one.
    const options = {
      cwd: mockTestCwd,
      entries: {relativeConfigLocation: null, relativeEntry: null},
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    expect(mockWorkbenchVitePlugins).not.toHaveBeenCalled()
    expect(config.root).toBe(mockTestCwd)
  })

  test('should not include federation plugin when disabled', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      isWorkbenchApp: false,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    const federationPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/federation',
    )

    expect(mockWorkbenchVitePlugins).not.toHaveBeenCalled()
    expect(federationPlugin).toBeUndefined()
  })

  test('should not include federation plugin when federation is undefined', async () => {
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'development' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)

    const federationPlugin = config.plugins?.find(
      (p) => p && typeof p === 'object' && 'name' in p && p.name === 'sanity/federation',
    )

    expect(mockWorkbenchVitePlugins).not.toHaveBeenCalled()
    expect(federationPlugin).toBeUndefined()
  })
})

describe('#finalizeViteConfig', () => {
  const mockTestRoot = convertToSystemPath('/test/root')
  const mockTestMain = convertToSystemPath('/test/main.js')

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('should re-assert the default rolldown options over a userland config', async () => {
    const {mergeConfig} = await import('vite')

    // The pristine config produced by getViteConfig, with the studio entry,
    // vendor entries, and other critical rolldown options.
    const defaultRolldownOptions = {
      input: {
        'react/index': convertToSystemPath('/pkg/react/index.js'),
        sanity: join(mockTestRoot, '.sanity/runtime/app.js'),
      },
      preserveEntrySignatures: 'exports-only' as const,
    }
    const defaultConfig: InlineConfig = {
      build: {rolldownOptions: defaultRolldownOptions},
      root: mockTestRoot,
    }

    // A userland vite hook returned a brand-new `rolldownOptions`, dropping
    // the vendor entries and `preserveEntrySignatures`.
    const userExtendedConfig: InlineConfig = {
      build: {rolldownOptions: {input: {main: mockTestMain}}},
      root: mockTestRoot,
    }

    await finalizeViteConfig(userExtendedConfig, defaultConfig)

    // The defaults are deep-merged back over the userland config: userland
    // additions (like the `main` input) survive the real mergeConfig, while
    // replaced critical options are healed.
    expect(mergeConfig).toHaveBeenCalledWith(userExtendedConfig, {
      build: {rolldownOptions: defaultRolldownOptions},
    })
  })

  test('should throw error when build.rolldownOptions.input is not an object', async () => {
    const inputConfig: InlineConfig = {
      build: {
        rolldownOptions: {
          input: convertToSystemPath('/single/entry.js'),
        },
      },
      root: mockTestRoot,
    }

    await expect(finalizeViteConfig(inputConfig, {})).rejects.toThrow(
      'Vite config must contain `build.rolldownOptions.input`, and it must be an object',
    )
  })

  test('should throw error when root is missing', async () => {
    const inputConfig: InlineConfig = {
      build: {
        rolldownOptions: {
          input: {
            main: mockTestMain,
          },
        },
      },
    }

    await expect(finalizeViteConfig(inputConfig, {})).rejects.toThrow(
      'Vite config must contain `root` property, and must point to the Sanity root directory',
    )
  })
})

describe('#extendViteConfigWithUserConfig', () => {
  const mockTest = convertToSystemPath('/test')

  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test('should return default config when user config is undefined', async () => {
    const defaultConfig: InlineConfig = {
      mode: 'development',
      root: mockTest,
    }
    const env: ConfigEnv = {command: 'build', mode: 'development'}

    const result = await extendViteConfigWithUserConfig(env, defaultConfig, undefined as never)

    expect(result).toBe(defaultConfig)
  })

  test('should merge user config object with default config', async () => {
    const {mergeConfig} = await import('vite')

    const defaultConfig: InlineConfig = {
      mode: 'development',
      root: mockTest,
    }
    const userConfig = {
      define: {custom: 'value'},
      server: {port: 4000},
    }
    const env: ConfigEnv = {command: 'build', mode: 'development'}

    const mergedConfig = {
      ...defaultConfig,
      ...userConfig,
    }
    vi.mocked(mergeConfig).mockReturnValue(mergedConfig)

    const result = await extendViteConfigWithUserConfig(env, defaultConfig, userConfig)

    expect(mergeConfig).toHaveBeenCalledWith(defaultConfig, userConfig)
    expect(result).toBe(mergedConfig)
  })

  test('should call user config function with default config and env', async () => {
    const defaultConfig: InlineConfig = {
      mode: 'development',
      root: mockTest,
    }
    const modifiedConfig = {
      ...defaultConfig,
      server: {port: 5000},
    }
    const userConfigFn = vi.fn().mockResolvedValue(modifiedConfig)
    const env: ConfigEnv = {command: 'build', mode: 'development'}

    const result = await extendViteConfigWithUserConfig(env, defaultConfig, userConfigFn)

    expect(userConfigFn).toHaveBeenCalledWith(defaultConfig, env)
    expect(result).toBe(modifiedConfig)
  })
})

describe('#onRolldownWarn and #suppressUnusedImport helper functions', () => {
  test('should suppress useDebugValue unused import warnings', async () => {
    const mockWarn = vi.fn()

    // Create a warning that should be suppressed
    const warning = {
      code: 'UNUSED_EXTERNAL_IMPORT' as const,
      message: 'useDebugValue is imported from external module "react"',
      names: ['useDebugValue', 'useState'],
    }

    // Access the onRolldownWarn function by testing getViteConfig in production mode
    // which includes the onwarn callback
    const options = {
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    }

    const config = await getViteConfig(options)
    const onwarn = config.build?.rolldownOptions?.onwarn

    expect(onwarn).toBeDefined()

    // Test that useDebugValue warnings are suppressed
    onwarn?.(warning, mockWarn)

    // Should modify warning.names to remove useDebugValue
    expect(warning.names).toEqual(['useState'])
    // Should still call warn since there are other names
    expect(mockWarn).toHaveBeenCalledWith(warning)
  })

  test('should completely suppress warning when only useDebugValue is present', async () => {
    const mockWarn = vi.fn()

    const warning = {
      code: 'UNUSED_EXTERNAL_IMPORT' as const,
      message: 'useDebugValue is imported from external module "react"',
      names: ['useDebugValue'],
    }

    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    const onwarn = config.build?.rolldownOptions?.onwarn
    onwarn?.(warning, mockWarn)

    // Should not call warn at all when only useDebugValue was present
    expect(mockWarn).not.toHaveBeenCalled()
  })

  test('should suppress warnings from node_modules', async () => {
    const mockWarn = vi.fn()

    const warning = {
      code: 'UNUSED_EXTERNAL_IMPORT' as const,
      ids: [join(convertToSystemPath('/project'), 'node_modules/some-lib/index.js')],
      message: 'Some warning from node_modules',
    }

    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    const onwarn = config.build?.rolldownOptions?.onwarn
    onwarn?.(warning, mockWarn)

    // Should not call warn for node_modules warnings
    expect(mockWarn).not.toHaveBeenCalled()
  })

  test('should not suppress other warning types', async () => {
    const mockWarn = vi.fn()

    const warning = {
      code: 'CIRCULAR_DEPENDENCY' as const,
      message: 'Circular dependency detected',
    }

    const config = await getViteConfig({
      cwd: mockTestCwd,
      entries: mockEntries,
      getEnvironmentVariables,
      mode: 'production' as const,
      reactCompiler: undefined,
    })

    const onwarn = config.build?.rolldownOptions?.onwarn
    onwarn?.(warning, mockWarn)

    // Should call warn for other warning types
    expect(mockWarn).toHaveBeenCalledWith(warning)
  })
})
