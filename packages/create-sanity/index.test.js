import {createHash} from 'node:crypto'

// eslint-disable-next-line import-js/no-extraneous-dependencies -- Vitest is a test-only dependency
import {afterEach, beforeEach, expect, test, vi} from 'vitest'

const {bootstrapBlueprint, reportBlueprintSetup, runInit} = vi.hoisted(() => ({
  bootstrapBlueprint: vi.fn(),
  reportBlueprintSetup: vi.fn(),
  runInit: vi.fn(),
}))

vi.mock('./bootstrapBlueprint.js', () => ({bootstrapBlueprint}))
vi.mock('./reportBlueprintSetup.js', () => ({reportBlueprintSetup}))
vi.mock('./dist/init.js', () => ({runInit}))

const blueprintArgs = ['--blueprints', '--yes', '--project', 'private-id', '--dataset', 'prod']
const standaloneDigest = createHash('sha256').update('private-token').digest('hex')
const delegatedDigest = createHash('sha256').update('delegated-token').digest('hex')
const originalArgs = process.argv
const originalExitCode = process.exitCode

// Runs the entry point, then the exit listener it adds, as when the process exits.
async function run(args, exitCode) {
  process.argv = [...originalArgs.slice(0, 2), ...args]
  const listeners = new Set(process.rawListeners('exit'))
  // eslint-disable-next-line eslint-js/no-restricted-syntax -- run the entry point with fresh arguments
  await import('./index.js')
  if (exitCode !== undefined) process.exitCode = exitCode
  for (const listener of process.rawListeners('exit')) {
    if (listeners.has(listener)) continue
    process.off('exit', listener)
    // Node 22.14 passes unsigned exit codes through; later versions sign them.
    listener(exitCode ?? process.exitCode ?? 0)
  }
  return process.exitCode
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.resetModules()
  for (const name of [
    'BUILD_NUMBER',
    'CI',
    'CONTINUOUS_INTEGRATION',
    'DO_NOT_TRACK',
    'SANITY_AUTH_TOKEN',
    'SANITY_CLI_BLUEPRINTS_ENABLED',
  ]) {
    vi.stubEnv(name, '')
  }
  runInit.mockResolvedValue()
})

afterEach(() => {
  process.argv = originalArgs
  process.exitCode = originalExitCode
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

test.each([
  {flags: ['--blueprints'], warnings: []},
  {env: 'true', flags: [], warnings: []},
  {env: 'YES', flags: [], warnings: []},
  {env: 'false', flags: ['--blueprints'], warnings: []},
  {
    flags: ['--with-blueprints'],
    warnings: ['Warning: The --with-blueprints flag is deprecated. Use --blueprints instead.\n'],
  },
  {flags: ['--no-blueprints', '--blueprints'], warnings: []},
])('reports standalone setup with $flags and env $env', async ({env, flags, warnings}) => {
  vi.stubEnv('SANITY_AUTH_TOKEN', 'private-token')
  vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', env)
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
  bootstrapBlueprint.mockImplementationOnce(() => {
    expect(reportBlueprintSetup).not.toHaveBeenCalled()
  })

  await run([...flags, ...blueprintArgs.slice(1)])

  expect(bootstrapBlueprint).toHaveBeenCalledOnce()
  expect(runInit).not.toHaveBeenCalled()
  expect(stderr.mock.calls).toEqual(warnings.map((warning) => [warning]))
  expect(reportBlueprintSetup).toHaveBeenCalledExactlyOnceWith(
    'standalone',
    'success',
    expect.any(Number),
    standaloneDigest,
  )
})

test.each([
  {args: [], invocation: 'without flags'},
  {args: [...blueprintArgs, '--no-blueprints'], invocation: 'with --no-blueprints'},
  {
    args: blueprintArgs.slice(1),
    env: 'false',
    invocation: 'with the environment variable set to false',
  },
  {
    args: [...blueprintArgs.slice(1), '--no-blueprints'],
    env: 'true',
    invocation: 'with --no-blueprints overriding the environment variable',
  },
])('delegates to Studio init $invocation', async ({args, env}) => {
  vi.stubEnv('SANITY_AUTH_TOKEN', 'private-token')
  vi.stubEnv('SANITY_CLI_BLUEPRINTS_ENABLED', env)

  expect(await run(args)).toBe(originalExitCode)

  expect(bootstrapBlueprint).not.toHaveBeenCalled()
  expect(runInit).toHaveBeenCalledOnce()
  expect(runInit.mock.calls[0][0]).toEqual(args)
  expect(runInit.mock.calls[0][1]).toBeUndefined()
  expect(reportBlueprintSetup).not.toHaveBeenCalled()
})

test('reports a standalone failure while preserving its error and exit code', async () => {
  vi.stubEnv('SANITY_AUTH_TOKEN', 'private-token')
  bootstrapBlueprint.mockRejectedValueOnce(new Error('a private error'))
  const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)

  expect(await run(blueprintArgs)).toBe(1)

  expect(stderr).toHaveBeenCalledWith('a private error\n')
  expect(reportBlueprintSetup).toHaveBeenCalledExactlyOnceWith(
    'standalone',
    'failed',
    expect.any(Number),
    standaloneDigest,
  )
})

test.each([
  [0, 'success'],
  [2, 'failed'],
  [3, 'cancelled'],
  [130, 'cancelled'],
  [0xc0_00_01_3a, 'cancelled'],
  [-1_073_741_510, 'cancelled'],
])('reports delegated setup exiting with %i', async (exitCode, outcome) => {
  runInit.mockImplementationOnce(async (_args, onTokenDigest) => {
    onTokenDigest(delegatedDigest)
  })

  await run(blueprintArgs, exitCode)

  expect(runInit).toHaveBeenCalledExactlyOnceWith(blueprintArgs, expect.any(Function))
  expect(reportBlueprintSetup).toHaveBeenCalledExactlyOnceWith(
    'delegated',
    outcome,
    expect.any(Number),
    delegatedDigest,
  )
})

test.each([['--yes'], ['--blueprints', '--help'], ['--blueprints', '-h'], ['--', '--blueprints']])(
  'skips setup telemetry for %j',
  async (...args) => {
    await run(args)
    expect(reportBlueprintSetup).not.toHaveBeenCalled()
  },
)

test.each(['darwin', 'win32'])(
  'records Ctrl+C once and preserves the interrupt on %s',
  async (platform) => {
    vi.stubEnv('SANITY_AUTH_TOKEN', 'private-token')
    const kill = vi.spyOn(process, 'kill').mockReturnValue(true)
    const exit = vi.spyOn(process, 'exit').mockImplementationOnce(() => {})
    bootstrapBlueprint.mockImplementationOnce(() => {
      const onInterrupt = process.rawListeners('SIGINT').at(-1)
      const originalPlatform = process.platform
      Object.defineProperty(process, 'platform', {value: platform})
      try {
        onInterrupt()
      } finally {
        Object.defineProperty(process, 'platform', {value: originalPlatform})
      }
    })

    await run(blueprintArgs)

    if (platform === 'win32') {
      expect(exit).toHaveBeenCalledExactlyOnceWith(0xc0_00_01_3a)
      expect(kill).not.toHaveBeenCalled()
    } else {
      expect(kill).toHaveBeenCalledExactlyOnceWith(process.pid, 'SIGINT')
      expect(exit).not.toHaveBeenCalled()
    }
    expect(reportBlueprintSetup).toHaveBeenCalledExactlyOnceWith(
      'standalone',
      'cancelled',
      expect.any(Number),
      standaloneDigest,
    )
  },
)

test('skips delegated telemetry when the CLI did not identify its account', async () => {
  expect(await run(blueprintArgs)).toBe(originalExitCode)
  expect(reportBlueprintSetup).not.toHaveBeenCalled()
})

test('skips the delegated telemetry channel when telemetry is disabled', async () => {
  vi.stubEnv('DO_NOT_TRACK', '1')
  expect(await run(blueprintArgs)).toBe(originalExitCode)
  expect(runInit).toHaveBeenCalledOnce()
  expect(runInit.mock.calls[0][1]).toBeUndefined()
  expect(reportBlueprintSetup).not.toHaveBeenCalled()
})

test('ignores a telemetry launch failure', async () => {
  vi.stubEnv('SANITY_AUTH_TOKEN', 'private-token')
  reportBlueprintSetup.mockImplementationOnce(() => {
    throw new Error('worker could not start')
  })
  expect(await run(blueprintArgs)).toBe(originalExitCode)
  expect(reportBlueprintSetup).toHaveBeenCalledOnce()
})
