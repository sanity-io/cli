import {Console} from 'node:console'

import {type CliConfig} from '@sanity/cli-core'
import {defineDashboard} from '@sanity/workbench-cli'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {hasBlueprintConfig} from '../../../../util/checkoutBlueprint.js'
import {createMockOutput, DEV_FLAGS as FLAGS, workbenchApp} from '../../__tests__/testHelpers.js'
import {getDevServerConfig} from '../getDevServerConfig.js'

vi.mock('../../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig: vi.fn(() => false)}))

vi.mock('@sanity/cli-core/ux', () => ({
  logSymbols: {error: '✖', info: 'ℹ', success: '✔', warning: '⚠'},
  spinner: vi.fn(() => ({
    start: vi.fn().mockReturnThis(),
    succeed: vi.fn(),
  })),
}))

describe('getDevServerConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  test("inlines the workbench app's slug as its id, and omits it for a plain project", () => {
    const workbench = getDevServerConfig({
      cliConfig: {app: workbenchApp()} as CliConfig,
      flags: FLAGS,
      httpPort: 3333,
      output: createMockOutput(),
      workDir: '/tmp',
    })
    expect(workbench.workbenchAppId).toBe('test-app')

    const plain = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output: createMockOutput(),
      workDir: '/tmp',
    })
    expect(plain.workbenchAppId).toBeUndefined()
  })

  test('resolves resource bindings only in Blueprints mode', () => {
    const options = {flags: FLAGS, output: createMockOutput(), workDir: '/tmp/studio'}

    vi.mocked(hasBlueprintConfig).mockReturnValue(true)
    expect(getDevServerConfig(options).resourceBindings).toBe(true)
    expect(
      getDevServerConfig({...options, flags: {...FLAGS, blueprints: false}}).resourceBindings,
    ).toBe(false)

    vi.mocked(hasBlueprintConfig).mockReturnValue(false)
    expect(getDevServerConfig(options).resourceBindings).toBe(false)
  })

  test('logs to stderr with --json', () => {
    const options = {cliConfig: {}, output: createMockOutput(), workDir: '/tmp'}

    expect(getDevServerConfig({...options, flags: {...FLAGS, json: true}}).logger).toBeInstanceOf(
      Console,
    )
    expect(getDevServerConfig({...options, flags: FLAGS}).logger).toBeUndefined()
  })

  test("serves a window view's src as the app entry when `entry` is omitted", () => {
    const config = getDevServerConfig({
      cliConfig: {
        app: workbenchApp({
          views: [{name: 'main', src: './src/window.tsx', surface: 'window', title: 'Main'}],
        }),
      } as CliConfig,
      flags: FLAGS,
      output: createMockOutput(),
      workDir: '/tmp',
    })
    expect(config.entry).toBe('./src/window.tsx')
  })

  test('serves a dashboard config as a workbench remote exposing its src', () => {
    const config = getDevServerConfig({
      cliConfig: {
        app: defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
      } as CliConfig,
      flags: FLAGS,
      output: createMockOutput(),
      workDir: '/tmp',
    })

    expect(config).toMatchObject({
      entry: undefined,
      exposes: {
        config: {appType: 'dashboard', organizationId: 'org-1', src: './src/dashboard.ts'},
      },
      isWorkbenchApp: true,
    })
  })

  test('should warn when both SANITY_STUDIO_BASEPATH env var and config basePath are set', () => {
    vi.stubEnv('SANITY_STUDIO_BASEPATH', '/env-base')
    const output = createMockOutput()
    const cliConfig: CliConfig = {project: {basePath: '/config-base'}}

    getDevServerConfig({
      cliConfig,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(output.warn).toHaveBeenCalledWith(
      'Overriding configured base path (/config-base) with value from environment variable (/env-base)',
    )
  })

  test('should warn when both SANITY_APP_BASEPATH env var and config basePath are set for apps', () => {
    vi.stubEnv('SANITY_APP_BASEPATH', '/env-base')
    const output = createMockOutput()
    const cliConfig: CliConfig = {app: {}, project: {basePath: '/config-base'}}

    getDevServerConfig({
      cliConfig,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(output.warn).toHaveBeenCalledWith(
      'Overriding configured base path (/config-base) with value from environment variable (/env-base)',
    )
  })

  test('should not warn when only config basePath is set', () => {
    const output = createMockOutput()
    const cliConfig: CliConfig = {project: {basePath: '/config-base'}}

    getDevServerConfig({
      cliConfig,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(output.warn).not.toHaveBeenCalled()
  })

  test('should not warn when only env var is set', () => {
    vi.stubEnv('SANITY_STUDIO_BASEPATH', '/env-base')
    const output = createMockOutput()

    getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(output.warn).not.toHaveBeenCalled()
  })

  test('should not warn when env var is set and cliConfig is undefined', () => {
    vi.stubEnv('SANITY_STUDIO_BASEPATH', '/env-base')
    const output = createMockOutput()

    getDevServerConfig({
      cliConfig: undefined,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(output.warn).not.toHaveBeenCalled()
  })

  test('should resolve reactStrictMode to true when SANITY_STUDIO_REACT_STRICT_MODE env var is "true"', () => {
    vi.stubEnv('SANITY_STUDIO_REACT_STRICT_MODE', 'true')
    const output = createMockOutput()

    const config = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(config.reactStrictMode).toBe(true)
  })

  test('should resolve reactStrictMode to false when SANITY_STUDIO_REACT_STRICT_MODE env var is "false"', () => {
    vi.stubEnv('SANITY_STUDIO_REACT_STRICT_MODE', 'false')
    const output = createMockOutput()

    const config = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(config.reactStrictMode).toBe(false)
  })

  test('should resolve reactStrictMode to false when env var is absent and cliConfig opts out explicitly', () => {
    const output = createMockOutput()
    const cliConfig: CliConfig = {reactStrictMode: false}

    const config = getDevServerConfig({
      cliConfig,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(config.reactStrictMode).toBe(false)
  })

  test('should resolve reactStrictMode to true when env var is absent and cliConfig opts in explicitly', () => {
    const output = createMockOutput()
    const cliConfig: CliConfig = {reactStrictMode: true}

    const config = getDevServerConfig({
      cliConfig,
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    expect(config.reactStrictMode).toBe(true)
  })

  test('should leave reactStrictMode undefined when env var is absent and cliConfig is unset', () => {
    const output = createMockOutput()

    const config = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output,
      workDir: '/tmp',
    })

    // Unset stays undefined so the studio runtime applies its own default,
    // matching main — coercing to `false` here would force strict mode off.
    expect(config.reactStrictMode).toBeUndefined()
  })

  test('binds the explicit httpPort over the flag-resolved one (workbench claimed the configured port)', () => {
    const withOverride = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      httpPort: 4001,
      output: createMockOutput(),
      workDir: '/tmp',
    })
    expect(withOverride.httpPort).toBe(4001)

    const withoutOverride = getDevServerConfig({
      cliConfig: {},
      flags: FLAGS,
      output: createMockOutput(),
      workDir: '/tmp',
    })
    expect(withoutOverride.httpPort).toBe(3333)
  })

  describe('experimental bundled dev mode', () => {
    test('enables bundledDev when unstable_bundledDev is set in sanity.cli.ts', () => {
      const config = getDevServerConfig({
        cliConfig: {unstable_bundledDev: true},
        flags: FLAGS,
        output: createMockOutput(),
        workDir: '/tmp',
      })

      expect(config.bundledDev).toBe(true)
    })

    test('respects an explicit unstable_bundledDev: false', () => {
      const config = getDevServerConfig({
        cliConfig: {unstable_bundledDev: false},
        flags: FLAGS,
        output: createMockOutput(),
        workDir: '/tmp',
      })

      expect(config.bundledDev).toBe(false)
    })

    test('defaults bundledDev to false when the config option is absent', () => {
      const config = getDevServerConfig({
        cliConfig: {},
        flags: FLAGS,
        output: createMockOutput(),
        workDir: '/tmp',
      })

      expect(config.bundledDev).toBe(false)
    })

    test('logs a notice when bundled dev mode is enabled', () => {
      const output = createMockOutput()

      getDevServerConfig({
        cliConfig: {unstable_bundledDev: true},
        flags: FLAGS,
        output,
        workDir: '/tmp',
      })

      expect(output.log).toHaveBeenCalledWith(
        expect.stringContaining('experimental Vite bundled dev mode'),
      )
    })

    test('does not log the notice when bundled dev mode is off', () => {
      const output = createMockOutput()

      getDevServerConfig({
        cliConfig: {},
        flags: FLAGS,
        output,
        workDir: '/tmp',
      })

      expect(output.log).not.toHaveBeenCalled()
    })
  })

  test.each([undefined, true, false])(
    'forwards unstable_documentComponent=%s as documentComponent',
    (unstable_documentComponent) => {
      const config = getDevServerConfig({
        cliConfig: {unstable_documentComponent},
        flags: FLAGS,
        output: createMockOutput(),
        workDir: '/tmp',
      })

      expect(config.documentComponent).toBe(unstable_documentComponent)
    },
  )
})
