import path from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {type DevServerOptions, startDevServer} from '../devServer.js'
import {prepareResourceBindings} from '../resourceBindings.js'

const mockGetViteConfig = vi.hoisted(() => vi.fn())
const mockWriteSanityRuntime = vi.hoisted(() => vi.fn())
const mockExtendViteConfigWithUserConfig = vi.hoisted(() => vi.fn())
const mockCreateServer = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-build/_internal/build', () => ({
  extendViteConfigWithUserConfig: mockExtendViteConfigWithUserConfig,
  getViteConfig: mockGetViteConfig,
  writeSanityRuntime: mockWriteSanityRuntime,
}))

vi.mock('@sanity/cli-build/_internal/env', () => ({
  getAppEnvironmentVariables: vi.fn(() => ({})),
  getStudioEnvironmentVariables: vi.fn(() => ({})),
}))

vi.mock('vite', async (importOriginal) => ({
  ...(await importOriginal<typeof import('vite')>()),
  createServer: mockCreateServer,
}))

vi.mock('../resourceBindings.js', () => ({prepareResourceBindings: vi.fn()}))

// The typegen plugin pulls in @sanity/codegen at load; keep the suite hermetic
// since these tests never enable typegen.
vi.mock('../vite/plugin-typegen.js', () => ({
  sanityTypegenPlugin: vi.fn(),
}))

function baseOptions(overrides: Partial<DevServerOptions> = {}): DevServerOptions {
  return {
    basePath: '/',
    cwd: '/tmp/project',
    httpPort: 3333,
    reactCompiler: undefined,
    reactStrictMode: undefined,
    resourceBindings: true,
    staticPath: '/tmp/project/static',
    ...overrides,
  }
}

describe('startDevServer', () => {
  beforeEach(() => {
    mockWriteSanityRuntime.mockResolvedValue({entries: {}, watcher: undefined})
    mockGetViteConfig.mockResolvedValue({configFile: false})
    mockCreateServer.mockResolvedValue({
      close: vi.fn().mockResolvedValue(undefined),
      config: {logger: {info: vi.fn()}, server: {port: 3333}},
      listen: vi.fn().mockResolvedValue(undefined),
      resolvedUrls: {local: ['http://localhost:3333/'], network: ['http://192.168.1.5:3333/']},
    })
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  test('adds the resource bindings plugin in Blueprints mode', async () => {
    const plugin = {name: 'sanity/resource-bindings'}
    vi.mocked(prepareResourceBindings).mockResolvedValueOnce(plugin)

    const onStackResolved = vi.fn()
    await startDevServer(baseOptions({onStackResolved}))

    expect(prepareResourceBindings).toHaveBeenCalledWith('/tmp/project', {
      blueprintDirectory: undefined,
      onStackResolved,
    })
    expect(mockGetViteConfig).toHaveBeenCalledWith(
      expect.objectContaining({additionalPlugins: [plugin]}),
    )
  })

  test('fails with the error when preparing the bindings fails', async () => {
    vi.mocked(prepareResourceBindings).mockRejectedValueOnce(new Error('broken link'))

    await expect(startDevServer(baseOptions())).rejects.toThrow('broken link')
  })

  test('resolves no bindings in classic mode', async () => {
    await startDevServer(baseOptions({resourceBindings: false}))

    expect(prepareResourceBindings).not.toHaveBeenCalled()
    expect(mockGetViteConfig).toHaveBeenCalledWith(expect.objectContaining({additionalPlugins: []}))
  })

  test('passes the logger to the Vite config', async () => {
    const logger = {} as Console

    await startDevServer(baseOptions({logger}))

    expect(mockGetViteConfig).toHaveBeenCalledWith(expect.objectContaining({logger}))
  })

  test('sends Vite logs to the logger even when the user config sets a customLogger', async () => {
    const logger = {log: vi.fn()} as unknown as Console
    mockExtendViteConfigWithUserConfig.mockImplementationOnce(async (_env, config) => ({
      ...config,
      customLogger: {info: vi.fn()},
    }))

    await startDevServer(baseOptions({logger, vite: {}}))
    mockCreateServer.mock.calls[0][0].customLogger.info('page reload src/App.tsx')

    expect(logger.log).toHaveBeenCalledWith(expect.stringContaining('page reload src/App.tsx'))
  })

  test("keeps the user config's logLevel for the logger", async () => {
    const logger = {log: vi.fn()} as unknown as Console
    mockExtendViteConfigWithUserConfig.mockImplementationOnce(async (_env, config) => ({
      ...config,
      logLevel: 'silent',
    }))

    await startDevServer(baseOptions({logger, vite: {}}))
    mockCreateServer.mock.calls[0][0].customLogger.info('page reload src/App.tsx')

    expect(logger.log).not.toHaveBeenCalled()
  })

  test('returns the first local URL Vite resolved', async () => {
    const {url} = await startDevServer(baseOptions())

    expect(url).toBe('http://localhost:3333/')
  })

  test('returns the network URL when Vite resolved no local URL', async () => {
    mockCreateServer.mockResolvedValueOnce({
      config: {server: {port: 3333}},
      listen: vi.fn(),
      resolvedUrls: {local: [], network: ['http://192.168.1.5:3333/']},
    })

    const {url} = await startDevServer(baseOptions())

    expect(url).toBe('http://192.168.1.5:3333/')
  })

  test('enables experimental.bundledDev on the vite config when bundledDev is set', async () => {
    await startDevServer(baseOptions({bundledDev: true}))

    expect(mockCreateServer).toHaveBeenCalledOnce()
    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig.experimental).toEqual({bundledDev: true})
  })

  test('points the bundler at the runtime HTML entry when bundledDev is set', async () => {
    await startDevServer(baseOptions({bundledDev: true, cwd: '/tmp/project'}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    // Without an explicit input, Vite bundled dev falls back to <root>/index.html
    // which does not exist in a Sanity project.
    expect(passedConfig.build.rolldownOptions.input).toBe(
      path.join('/tmp/project', '.sanity', 'runtime', 'index.html'),
    )
  })

  test('sets strictExecutionOrder when bundledDev is set', async () => {
    await startDevServer(baseOptions({bundledDev: true}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    // Without this, shared chunks can evaluate before the entry chunk's
    // react-refresh preamble and throw "@vitejs/plugin-react can't detect preamble".
    expect(passedConfig.build.rolldownOptions.output).toEqual({strictExecutionOrder: true})
  })

  test('preserves existing rolldown output options when enabling strictExecutionOrder', async () => {
    mockGetViteConfig.mockResolvedValue({
      build: {rolldownOptions: {output: {exports: 'named'}}},
      configFile: false,
    })

    await startDevServer(baseOptions({bundledDev: true}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig.build.rolldownOptions.output).toEqual({
      exports: 'named',
      strictExecutionOrder: true,
    })
  })

  test('applies strictExecutionOrder to each entry when rolldown output is an array', async () => {
    mockGetViteConfig.mockResolvedValue({
      build: {rolldownOptions: {output: [{exports: 'named'}, {format: 'es'}]}},
      configFile: false,
    })

    await startDevServer(baseOptions({bundledDev: true}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig.build.rolldownOptions.output).toEqual([
      {exports: 'named', strictExecutionOrder: true},
      {format: 'es', strictExecutionOrder: true},
    ])
  })

  test.each([undefined, true, false])(
    'forwards documentComponent=%s to the runtime writer',
    async (documentComponent) => {
      await startDevServer(baseOptions({documentComponent}))

      expect(mockWriteSanityRuntime).toHaveBeenCalledWith(
        expect.objectContaining({documentComponent, watch: true}),
      )
    },
  )

  test('does not touch experimental or build options when bundledDev is off', async () => {
    await startDevServer(baseOptions({bundledDev: false}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig.experimental).toBeUndefined()
    expect(passedConfig.build?.rolldownOptions).toBeUndefined()
  })

  test('preserves other experimental options while enabling bundledDev', async () => {
    mockGetViteConfig.mockResolvedValue({
      configFile: false,
      experimental: {hmrPartialAccept: true},
    })

    await startDevServer(baseOptions({bundledDev: true}))

    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig.experimental).toEqual({bundledDev: true, hmrPartialAccept: true})
  })

  test('applies user vite config on top of the bundledDev-enabled config', async () => {
    mockExtendViteConfigWithUserConfig.mockResolvedValue({configFile: false, marker: 'user'})

    await startDevServer(baseOptions({bundledDev: true, vite: {}}))

    // The user extension receives the config with bundledDev already enabled...
    expect(mockExtendViteConfigWithUserConfig).toHaveBeenCalledOnce()
    const configPassedToExtend = mockExtendViteConfigWithUserConfig.mock.calls[0][1]
    expect(configPassedToExtend.experimental).toEqual({bundledDev: true})
    expect(configPassedToExtend.build.rolldownOptions.output).toEqual({
      strictExecutionOrder: true,
    })

    // ...and createServer receives the user-extended result.
    const passedConfig = mockCreateServer.mock.calls[0][0]
    expect(passedConfig).toEqual({configFile: false, marker: 'user'})
  })
})
