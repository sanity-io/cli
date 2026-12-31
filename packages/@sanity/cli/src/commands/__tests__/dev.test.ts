import {type CliConfig} from '@sanity/cli-core'
import {describe, expect, onTestFinished, test, vi} from 'vitest'

import {createMockSanityCommand} from '../../../test/mockSanityCommand.js'
import {workbenchApp} from '../../actions/dev/__tests__/testHelpers.js'
import {devAction} from '../../actions/dev/devAction.js'
import {resolveStudioCommandConfig} from '../../actions/targets/blueprintMode.js'

// First: create the mocks and mocked SanityCommand class
const {MockedSanityCommand, mocks} = createMockSanityCommand()

// Second: install the mock on cli-core
vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    SanityCommand: MockedSanityCommand,
  }
})

vi.mock(import('../../actions/dev/devAction.js'), () => ({
  devAction: vi.fn(),
}))

vi.mock(import('../../actions/targets/blueprintMode.js'), () => ({
  getStudioCommandWorkDir: async (command) => (await command.getProjectRoot()).directory,
  resolveStudioCommandConfig: vi.fn(async ({loadCliConfig}) => ({
    cliConfig: await loadCliConfig(),
    mode: 'classic' as const,
  })),
}))

vi.mock(import('../../actions/targets/resolveStudioCommand.js'), async (importOriginal) => {
  const actual = await importOriginal()
  return {...actual, resolveStudioCommand: vi.fn(actual.resolveStudioCommand)}
})

// Finally, import the module under test: dev command
const {resolveStudioCommand} = await import('../../actions/targets/resolveStudioCommand.js')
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
    vi.mocked(resolveStudioCommand).mockImplementationOnce(async ({warn}) => {
      warn('Using the Blueprint Stack')
      return {cliConfig: {}, mode: 'classic', onStackResolved: undefined, workDir: '/tmp/studio'}
    })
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
    expect(mocks.SanityCmdOutputLogDiagnostic).toHaveBeenCalledWith(
      'Warning: Using the Blueprint Stack',
    )
    expect(mocks.SanityCmdOutputWarn).not.toHaveBeenCalled()
  })
})

describe('#dev in Blueprints mode', () => {
  test('starts the dev server for a Studio selected by resource name', async () => {
    const onStackResolved = vi.fn()
    vi.mocked(resolveStudioCommand).mockResolvedValueOnce({
      blueprintDirectory: '/tmp',
      cliConfig: {},
      mode: 'blueprints',
      onStackResolved,
      studio: {
        autoUpdates: {enabled: true},
        name: 'editorial',
        root: 'editorial',
        slug: 'editorial',
        title: 'Editorial',
        type: 'sanity.studio',
      },
      workDir: '/tmp/editorial',
    })
    vi.mocked(devAction).mockResolvedValue({close: vi.fn()})

    await DevCommand.run(['--studio=editorial'])

    expect(resolveStudioCommand).toHaveBeenCalledWith(
      expect.objectContaining({studioName: 'editorial'}),
    )
    expect(devAction).toHaveBeenCalledWith(
      expect.objectContaining({
        blueprintDirectory: '/tmp',
        blueprintMode: 'blueprints',
        onStackResolved,
        workDir: '/tmp/editorial',
      }),
    )
  })

  test('passes the mode and the CLI config the Blueprint resolved to the dev server', async () => {
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({directory: '/tmp/studio'})
    vi.mocked(resolveStudioCommandConfig).mockResolvedValueOnce({
      cliConfig: {},
      mode: 'blueprints',
    })
    vi.mocked(devAction).mockResolvedValue({close: vi.fn()})

    await DevCommand.run(['--no-blueprints'])

    expect(resolveStudioCommandConfig).toHaveBeenCalledWith(
      expect.objectContaining({blueprints: false, workDir: '/tmp/studio'}),
    )
    expect(devAction).toHaveBeenCalledWith(
      expect.objectContaining({
        blueprintMode: 'blueprints',
        cliConfig: {},
        isApp: false,
        workDir: '/tmp/studio',
      }),
    )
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
