import {testCommand} from '@sanity/cli-test'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {InitError} from '../../../actions/init/initError.js'
import {InitCommand} from '../../init.js'

const mockInitAction = vi.hoisted(() => vi.fn())
const mockIsInteractive = vi.hoisted(() => vi.fn().mockReturnValue(true))
const mockIsCi = vi.hoisted(() => vi.fn().mockReturnValue(false))

vi.mock('../../../actions/init/initAction.js', () => ({
  initAction: mockInitAction,
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    isCi: mockIsCi,
    isInteractive: mockIsInteractive,
  }
})

describe('Blueprint setup', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test.each([
    {argv: [], withBlueprints: undefined},
    {argv: ['--blueprints'], withBlueprints: true},
    {argv: ['--with-blueprints'], withBlueprints: true},
    {argv: [], env: 'true', withBlueprints: true},
    {argv: [], env: 'YES', withBlueprints: true},
    {argv: [], env: 'false', withBlueprints: false},
    {argv: ['--blueprints'], env: 'false', withBlueprints: true},
    {argv: ['--no-blueprints', '--template', 'clean'], env: 'true', withBlueprints: false},
    {argv: ['--blueprints', '--no-blueprints'], withBlueprints: false},
  ])('sets Blueprint mode from $argv with env $env', async ({argv, env, withBlueprints}) => {
    vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', env)
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, argv, {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({withBlueprints}),
      expect.any(Object),
    )
  })

  test('rejects a Studio template with --blueprints', async () => {
    const {error} = await testCommand(InitCommand, ['--blueprints', '--template', 'clean'], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    expect(error?.message).toMatch(/cannot also be provided/)
    expect(mockInitAction).not.toHaveBeenCalled()
  })
})

describe('mcpMode resolution', () => {
  afterEach(() => {
    vi.clearAllMocks()
    mockIsInteractive.mockReturnValue(true)
    mockIsCi.mockReturnValue(false)
  })

  test('sets mcpMode to "prompt" by default (interactive, no --yes)', async () => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, [], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({mcpMode: 'prompt'}),
      expect.any(Object),
    )
  })

  test('sets mcpMode to "auto" when --yes is passed in interactive env', async () => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, ['--yes'], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({mcpMode: 'auto'}),
      expect.any(Object),
    )
  })

  test('sets mcpMode to "skip" when --no-mcp is passed', async () => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, ['--no-mcp'], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({mcpMode: 'skip'}),
      expect.any(Object),
    )
  })

  test.each([
    {args: [], ci: true, expected: 'skip', name: 'non-interactive CI'},
    {args: [], ci: false, expected: 'auto', name: 'non-interactive outside CI'},
    {args: ['--no-mcp'], ci: false, expected: 'skip', name: 'non-interactive with --no-mcp'},
    {args: ['--yes'], ci: true, expected: 'skip', interactive: true, name: 'CI with a TTY'},
  ])('sets mcpMode to "$expected" in $name', async ({args, ci, expected, interactive = false}) => {
    mockIsInteractive.mockReturnValue(interactive)
    mockIsCi.mockReturnValue(ci)
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, args, {
      mocks: {isInteractive: interactive, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({mcpMode: expected}),
      expect.any(Object),
    )
  })
})

describe('skillsMode resolution', () => {
  afterEach(() => {
    vi.clearAllMocks()
    mockIsInteractive.mockReturnValue(true)
    mockIsCi.mockReturnValue(false)
  })

  test('sets skillsMode to "auto" by default (interactive)', async () => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, [], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({skillsMode: 'auto'}),
      expect.any(Object),
    )
  })

  test('sets skillsMode to "skip" when --no-skills is passed', async () => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, ['--no-skills'], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({skillsMode: 'skip'}),
      expect.any(Object),
    )
  })

  test('sets skillsMode to "skip" when not interactive (CI)', async () => {
    mockIsInteractive.mockReturnValue(false)
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, [], {
      mocks: {isInteractive: false, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({skillsMode: 'skip'}),
      expect.any(Object),
    )
  })

  test.each([
    {args: [], name: 'without --yes'},
    {args: ['--yes'], name: 'with --yes'},
  ])('sets skillsMode to "skip" in CI with a TTY $name', async ({args}) => {
    mockIsCi.mockReturnValue(true)
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, args, {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({mcpMode: 'skip', skillsMode: 'skip'}),
      expect.any(Object),
    )
  })

  test('sets skillsMode to "auto" in staging Sanity env when interactive', async () => {
    const previous = process.env.SANITY_INTERNAL_ENV
    process.env.SANITY_INTERNAL_ENV = 'staging'
    mockInitAction.mockResolvedValue(undefined)

    try {
      const {error} = await testCommand(InitCommand, [], {
        mocks: {isInteractive: true, token: 'test-token'},
      })

      if (error) throw error
      expect(mockInitAction).toHaveBeenCalledWith(
        expect.objectContaining({skillsMode: 'auto'}),
        expect.any(Object),
      )
    } finally {
      if (previous === undefined) {
        delete process.env.SANITY_INTERNAL_ENV
      } else {
        process.env.SANITY_INTERNAL_ENV = previous
      }
    }
  })
})

describe('install resolution', () => {
  afterEach(() => {
    vi.clearAllMocks()
    mockIsInteractive.mockReturnValue(true)
  })

  test.each([
    {argv: [], expected: true, label: 'installs by default'},
    {argv: ['--yes'], expected: true, label: 'still installs with --yes'},
    {argv: ['--install'], expected: true, label: 'installs with explicit --install'},
    {argv: ['--no-install'], expected: false, label: 'skips the install with --no-install'},
    {argv: ['--yes', '--no-install'], expected: false, label: 'skips with --yes --no-install'},
  ])('$label', async ({argv, expected}) => {
    mockInitAction.mockResolvedValue(undefined)

    const {error} = await testCommand(InitCommand, argv, {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    if (error) throw error
    expect(mockInitAction).toHaveBeenCalledWith(
      expect.objectContaining({install: expected}),
      expect.any(Object),
    )
  })
})

describe('error handling', () => {
  afterEach(() => {
    vi.clearAllMocks()
    mockIsInteractive.mockReturnValue(true)
  })

  test('translates InitError to oclif error', async () => {
    mockInitAction.mockRejectedValue(new InitError('something broke', 1))

    const {error} = await testCommand(InitCommand, [], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.oclif?.exit).toBe(1)
    expect(error?.message).toContain('something broke')
  })

  test('re-throws non-InitError errors', async () => {
    mockInitAction.mockRejectedValue(new TypeError('unexpected'))

    const {error} = await testCommand(InitCommand, [], {
      mocks: {isInteractive: true, token: 'test-token'},
    })

    expect(error).toBeInstanceOf(TypeError)
    expect(error?.message).toBe('unexpected')
  })
})
