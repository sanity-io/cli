import {type CliConfig} from '@sanity/cli-core'
import {NotFoundError} from '@sanity/cli-core/errors'
import {describe, expect, onTestFinished, test, vi} from 'vitest'

import {createMockSanityCommand} from '../../../test/mockSanityCommand.js'
import {workbenchApp} from '../../actions/dev/__tests__/testHelpers.js'
import {devAction} from '../../actions/dev/devAction.js'
import {findBlueprintStudio} from '../../util/blueprintStudio.js'
import {hasBlueprintConfig} from '../../util/checkoutBlueprint.js'

// First: create the mocks and mocked SanityCommand class
const {MockedSanityCommand, mocks} = createMockSanityCommand()

// Second: install the mock on cli-core
vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    SanityCommand: MockedSanityCommand,
    tryFindStudioConfigPath: vi.fn(async () => '/tmp/studio/sanity.config.ts'),
  }
})

vi.mock(import('../../actions/dev/devAction.js'), () => ({
  devAction: vi.fn(),
}))

vi.mock(import('../../util/checkoutBlueprint.js'), () => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))

vi.mock(import('../../util/blueprintStudio.js'), () => ({findBlueprintStudio: vi.fn()}))

// Finally, import the module under test: dev command
const {DevCommand, shouldWarnDashboardFlagIgnored} = await import('../dev.js')

describe('#dev', () => {
  test('shows an error for invalid flags', async () => {
    await expect(DevCommand.run(['--invalid'])).rejects.toThrow(
      expect.objectContaining({
        message: expect.stringContaining('Nonexistent flag: --invalid'),
      }),
    )
  })

  test('--json prints the dev summary as JSON and sends logs and warnings to stderr', async () => {
    const summary = {
      durationMs: 120,
      notices: [],
      organizationId: null,
      serverUrl: 'http://localhost:3333',
      title: null,
      type: 'studio' as const,
      url: 'http://localhost:3333/',
    }
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    onTestFinished(() => stderr.mockRestore())
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({directory: '/tmp/sanity-project'})
    mocks.SanityCmdGetCliConfig.mockResolvedValue({})
    vi.mocked(devAction).mockImplementation(async ({output}) => {
      output.log('Starting dev server')
      output.warn('Port 3333 is in use')
      return {close: vi.fn(), summary}
    })

    await DevCommand.run(['--json'])

    expect(mocks.SanityCmdOutputLogJson).toHaveBeenCalledWith(summary)
    expect(mocks.SanityCmdOutputLog).not.toHaveBeenCalled()
    expect(stderr).toHaveBeenCalledWith('Starting dev server\n')
    expect(mocks.SanityCmdOutputLogDiagnostic).toHaveBeenCalledWith('Warning: Port 3333 is in use')
  })
})

describe('#dev without sanity.cli', () => {
  const missingCliConfig = new NotFoundError(
    'No CLI config found at /tmp/studio/sanity.cli.(ts|js)',
  )

  test('starts with an empty CLI config when the blueprint declares the studio', async () => {
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({directory: '/tmp/studio'})
    mocks.SanityCmdGetCliConfig.mockRejectedValue(missingCliConfig)
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)
    vi.mocked(findBlueprintStudio).mockResolvedValue({
      blueprintPath: '/tmp/sanity.blueprint.ts',
      status: 'loaded',
      studio: {
        autoUpdates: {enabled: true},
        name: 'studio',
        root: 'studio',
        slug: 'studio',
        title: 'Studio',
        type: 'sanity.studio',
      },
    })
    vi.mocked(devAction).mockResolvedValue({close: vi.fn()})

    await DevCommand.run([])

    expect(hasBlueprintConfig).toHaveBeenCalledWith('/tmp/studio')
    expect(devAction).toHaveBeenCalledWith(
      expect.objectContaining({
        blueprintMode: 'blueprints',
        cliConfig: {},
        isApp: false,
        workDir: '/tmp/studio',
      }),
    )
  })

  test('still requires sanity.cli when the blueprint does not declare the studio', async () => {
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({directory: '/tmp/studio'})
    mocks.SanityCmdGetCliConfig.mockRejectedValue(missingCliConfig)
    vi.mocked(hasBlueprintConfig).mockReturnValue(true)
    vi.mocked(findBlueprintStudio).mockResolvedValue({
      blueprintPath: '/tmp/sanity.blueprint.ts',
      status: 'loaded',
      studio: undefined,
    })
    vi.mocked(devAction).mockClear()

    await expect(DevCommand.run([])).rejects.toThrow('No CLI config found')
    expect(devAction).not.toHaveBeenCalled()
  })

  test('still requires sanity.cli outside a Blueprint', async () => {
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({directory: '/tmp/studio'})
    mocks.SanityCmdGetCliConfig.mockRejectedValue(missingCliConfig)
    vi.mocked(hasBlueprintConfig).mockReturnValue(false)
    vi.mocked(devAction).mockClear()

    await expect(DevCommand.run([])).rejects.toThrow('No CLI config found')
    expect(devAction).not.toHaveBeenCalled()
  })
})

describe('shouldWarnDashboardFlagIgnored', () => {
  const workbenchConfig = {app: workbenchApp()} as CliConfig

  test('warns for a workbench app whenever --load-in-dashboard is passed', () => {
    expect(shouldWarnDashboardFlagIgnored(workbenchConfig, true)).toBe(true)
    expect(shouldWarnDashboardFlagIgnored(workbenchConfig, false)).toBe(true)
  })

  test('does not warn when the flag is omitted', () => {
    expect(shouldWarnDashboardFlagIgnored(workbenchConfig, undefined)).toBe(false)
  })

  test('does not warn for non-workbench projects', () => {
    expect(shouldWarnDashboardFlagIgnored(undefined, true)).toBe(false)
    expect(shouldWarnDashboardFlagIgnored({} as CliConfig, true)).toBe(false)
  })
})
