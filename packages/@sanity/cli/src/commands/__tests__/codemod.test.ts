import {execSync, spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'

import {testCommand} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import cliPackage from '../../../package.json' with {type: 'json'}
import {dashboardViewsV1} from '../../actions/codemods/dashboardViewsV1.js'
import {CodeModFinalizeError} from '../../actions/codemods/types.js'
import {CodemodRunTrace} from '../../telemetry/codemod.telemetry.js'
import {CodemodCommand, gitIgnorePatterns, JSCODESHIFT, parseAnswers} from '../codemod.js'

const mockGetLocalPackageVersion = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getLocalPackageVersion: mockGetLocalPackageVersion,
  }
})

const mockDashboardPrepare = vi.hoisted(() => vi.fn())
const mockDashboardFinalize = vi.hoisted(() => vi.fn())

vi.mock('../../actions/codemods/dashboard.js', () => ({
  dashboard: {
    answers: {slug: 'The application slug'},
    description: '',
    extensions: ['js', 'mjs', 'ts'],
    filename: 'dashboard.js',
    finalize: mockDashboardFinalize,
    prepare: mockDashboardPrepare,
    purpose: 'Move an existing Studio or SDK app onto the Dashboard',
    workerLimit: 4,
  },
}))

vi.mock('node:child_process')
vi.mock('node:fs')

const mockSpawn = vi.mocked(spawn)
const mockExecSync = vi.mocked(execSync)
const mockReadFileSync = vi.mocked(readFileSync)

const createSpawnMock = (exitCode = 0) => {
  const killMock = vi.fn()
  const onMock = vi.fn((event, cb) => {
    if (event === 'close') cb(exitCode)
  })
  const childProcess = {
    kill: killMock,
    on: onMock,
  }
  const spawnMock = vi.fn().mockReturnValue(childProcess)
  mockSpawn.mockImplementation(spawnMock)
  return {childProcess, killMock, onMock, spawnMock}
}

const setupBasicMocks = (options = {}) => {
  const defaults = {
    exitCode: 0,
    gitIgnore: undefined as string | undefined,
    npxOutput: 'npm exec',
    packageVersion: '4.0.0',
  }
  const config = {...defaults, ...options}

  if (config.packageVersion !== null) {
    mockGetLocalPackageVersion.mockResolvedValue(config.packageVersion)
  }
  mockReadFileSync.mockImplementation(() => {
    if (config.gitIgnore === undefined) throw new Error('ENOENT')
    return config.gitIgnore
  })
  mockExecSync.mockReturnValue(config.npxOutput)

  return createSpawnMock(config.exitCode)
}

/** A telemetry `trace` mock, and the spies of the trace it returns. */
function mockTrace() {
  const run = {complete: vi.fn(), error: vi.fn(), log: vi.fn(), start: vi.fn()}
  return {run, trace: vi.fn().mockReturnValue({...run, newContext: vi.fn()})}
}

describe('#codemod', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('lists available codemods when no name provided', async () => {
    const {stdout} = await testCommand(CodemodCommand, [''])

    expect(stdout).toContain('Available code modifications:')
    expect(stdout).toContain('reactIconsV3')
    expect(stdout).toContain('partsTypeDirective')
    expect(stdout).toContain('deskRename')
    expect(stdout).toContain('dashboard')
    expect(stdout).toContain('dashboard-views-v1')
    expect(stdout).toContain('studio-v7 - Migrate a Studio to v7')
  })

  test('runs the jscodeshift major the transforms are tested with', () => {
    const major = /\d+/.exec(cliPackage.devDependencies.jscodeshift)?.[0]

    expect(JSCODESHIFT).toBe(`jscodeshift@${major}`)
  })

  test('validates codemod exists', async () => {
    const {error} = await testCommand(CodemodCommand, ['nonexistent'])

    expect(error?.message).toContain('Codemod with name "nonexistent" not found')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('handles case-insensitive codemod names', async () => {
    const {spawnMock} = setupBasicMocks()

    await testCommand(CodemodCommand, ['REACTICONSV3'])

    expect(spawnMock).toHaveBeenCalledWith(
      'npx',
      expect.arrayContaining(['jscodeshift@17', '-t', expect.stringContaining('reactIconsV3.js')]),
      expect.any(Object),
    )
  })

  test('makes jscodeshift fail on a file it cannot transform', async () => {
    const {spawnMock} = setupBasicMocks()

    await testCommand(CodemodCommand, ['reactIconsV3'])

    expect(spawnMock.mock.calls[0][1]).toContain('--fail-on-error')
  })

  test('passes a configured worker limit to jscodeshift', async () => {
    const {spawnMock} = setupBasicMocks()
    mockDashboardPrepare.mockResolvedValue({options: {}, paths: []})

    await testCommand(CodemodCommand, ['dashboard'])

    expect(spawnMock.mock.calls[0][1]).toContain('--cpus=4')
  })

  test('runs codemod with dry flag', async () => {
    const {spawnMock} = setupBasicMocks()

    await testCommand(CodemodCommand, ['reactIconsV3', '--dry'])

    expect(spawnMock).toHaveBeenCalledWith(
      'npx',
      expect.arrayContaining(['jscodeshift@17', '--dry']),
      expect.any(Object),
    )
  })

  test('skips verification when --no-verify flag is used', async () => {
    const {spawnMock} = setupBasicMocks({packageVersion: null})

    await testCommand(CodemodCommand, ['reactIconsV3', '--no-verify'])

    expect(mockGetLocalPackageVersion).not.toHaveBeenCalled()
    expect(spawnMock).toHaveBeenCalled()
  })

  test('ignores what .gitignore ignores', async () => {
    const {spawnMock} = setupBasicMocks({gitIgnore: '/dist\n.env.*\n!.env.example\n'})

    await testCommand(CodemodCommand, ['partsTypeDirective'])

    const args = spawnMock.mock.calls[0][1] as string[]
    expect(args).toEqual(
      expect.arrayContaining(['--ignore-pattern', '/dist', '--ignore-pattern', '.env.*']),
    )
    expect(args).not.toContain('--ignore-config')
  })

  test('turns .gitignore into ignore patterns without negations, which would match every file', () => {
    expect(gitIgnorePatterns('# build\n/dist\n\n  .env.*  \n!.env.example\r\ncoverage/\n')).toEqual(
      ['/dist', '.env.*', 'coverage/'],
    )
  })

  describe('extension handling', () => {
    test('defaults to js,ts,tsx', async () => {
      const {spawnMock} = setupBasicMocks({packageVersion: null})

      await testCommand(CodemodCommand, ['partsTypeDirective'])

      expect(spawnMock).toHaveBeenCalledWith(
        'npx',
        expect.arrayContaining(['--extensions', 'js,ts,tsx']),
        expect.any(Object),
      )
    })

    test("uses the codemod's own extensions when the flag isn't passed", async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      await testCommand(CodemodCommand, ['dashboard'])

      expect(spawnMock).toHaveBeenCalledWith(
        'npx',
        expect.arrayContaining(['--extensions', 'js,mjs,ts']),
        expect.any(Object),
      )
    })

    test("prefers the flag over the codemod's own extensions", async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      await testCommand(CodemodCommand, ['dashboard', '--extensions', 'tsx'])

      expect(spawnMock).toHaveBeenCalledWith(
        'npx',
        expect.arrayContaining(['--extensions', 'tsx']),
        expect.any(Object),
      )
    })

    test.each([
      {
        description: 'handles custom extensions',
        expected: 'jsx,mjs',
        input: 'jsx,mjs',
      },
      {
        description: 'normalizes extension handling with dots',
        expected: 'tsx,ts',
        input: '.tsx,.ts',
      },
      {
        description: 'handles extensions with spaces and mixed formatting',
        expected: 'jsx,mjs,ts',
        input: ' .jsx , .mjs , ts ',
      },
    ])('$description', async ({expected, input}) => {
      const {spawnMock} = setupBasicMocks({packageVersion: null})

      await testCommand(CodemodCommand, ['partsTypeDirective', '--extensions', input])

      expect(spawnMock).toHaveBeenCalledWith(
        'npx',
        expect.arrayContaining(['--extensions', expected]),
        expect.any(Object),
      )
    })
  })

  describe('npx availability', () => {
    test.each([
      {
        description: 'throws error when npx is not available',
        expectedError: 'Failed to run "npx"',
        mockImpl: () => {
          throw new Error('Command not found')
        },
      },
      {
        description: 'throws error when npx help output does not contain npm',
        expectedError:
          'Failed to run "npx" - required to run codemods. Do you have a recent version of npm installed?',
        mockImpl: () => 'some other tool help that does not include',
      },
    ])('$description', async ({expectedError, mockImpl}) => {
      mockExecSync.mockImplementationOnce(mockImpl)

      const {error} = await testCommand(CodemodCommand, ['partsTypeDirective'])

      expect(error?.message).toContain(expectedError)
      expect(error?.oclif?.exit).toBe(1)
    })
  })

  describe('prepare step', () => {
    test('passes prepared options to the transform and targets only the prepared paths', async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({
        options: {slug: 'acme-dashboard', title: '2024'},
        paths: ['/project/sanity.cli.ts'],
      })

      await testCommand(CodemodCommand, ['dashboard'])

      const args = spawnMock.mock.calls[0][1] as string[]
      // JSON-encoded so jscodeshift's JSON.parse keeps "2024" a string
      expect(args).toEqual(expect.arrayContaining(['--slug="acme-dashboard"', '--title="2024"']))
      expect(args.at(-1)).toBe('/project/sanity.cli.ts')
      expect(args).not.toContain(process.cwd())
    })

    test.each([
      [['dashboard'], false],
      [['dashboard', '--dry'], true],
    ])('tells prepare whether %j is a dry run', async (args, dry) => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      await testCommand(CodemodCommand, args)

      expect(mockDashboardPrepare).toHaveBeenCalledWith(expect.objectContaining({dry}))
    })

    test('runs dashboard-views-v1 through its TypeScript transform', async () => {
      const {spawnMock} = setupBasicMocks()
      vi.spyOn(dashboardViewsV1, 'prepare').mockResolvedValue({
        options: {},
        paths: ['/project/src/views/tile.tsx'],
      })

      await testCommand(CodemodCommand, ['dashboard-views-v1'])

      const args = spawnMock.mock.calls[0][1] as string[]
      expect(args[args.indexOf('-t') + 1]).toMatch(/codemods[/\\]dashboardViewsV1\.ts$/)
    })

    test('does not run the transform when prepare fails', async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockRejectedValue(
        new Error('This project is already a Dashboard application.'),
      )

      const {error} = await testCommand(CodemodCommand, ['dashboard'])

      expect(error?.message).toContain('This project is already a Dashboard application.')
      expect(spawnMock).not.toHaveBeenCalled()
    })
  })

  describe('answers', () => {
    test('passes --option answers to prepare', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      await testCommand(CodemodCommand, ['dashboard', '--option', 'slug=acme = co'])

      expect(mockDashboardPrepare).toHaveBeenCalledWith(
        expect.objectContaining({answers: {slug: 'acme = co'}}),
      )
    })

    test.each([
      [
        ['dashboard', '--option', 'title=Acme'],
        'This codemod has no option "title". It takes: slug.',
      ],
      [['dashboard', '--option', 'slug'], 'Expected --option key=value, got "slug".'],
      [['partsTypeDirective', '--option', 'x=1'], 'This codemod takes no options, but got "x".'],
    ])('rejects %j', async (args, message) => {
      const {spawnMock} = setupBasicMocks()

      const {error} = await testCommand(CodemodCommand, args)

      expect(error?.message).toContain(message)
      expect(error?.oclif?.exit).toBe(2)
      expect(spawnMock).not.toHaveBeenCalled()
    })

    test('lists the answers each codemod takes', async () => {
      const {stdout} = await testCommand(CodemodCommand, [])

      expect(stdout).toContain('  --option slug=… The application slug')
    })

    test('parses answers without any', () => {
      expect(parseAnswers([], {description: '', filename: '', purpose: ''})).toEqual({})
    })
  })

  describe('finalize step', () => {
    test.each([
      [['dashboard'], false],
      [['dashboard', '--dry'], true],
    ])('runs after the transform for %j with the prepared options', async (args, dry) => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({
        options: {slug: 'acme'},
        paths: ['/project/sanity.cli.ts'],
      })
      mockDashboardFinalize.mockImplementation(async () => {
        expect(spawnMock).toHaveBeenCalled()
      })

      const {error} = await testCommand(CodemodCommand, args)

      expect(error?.oclif?.exit ?? 0).toBe(0)
      expect(mockDashboardFinalize).toHaveBeenCalledWith(
        expect.objectContaining({dry, options: {slug: 'acme'}, workDir: process.cwd()}),
      )
    })

    test('is skipped when the transform fails', async () => {
      setupBasicMocks({exitCode: 1})
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      const {error} = await testCommand(CodemodCommand, ['dashboard'])

      expect(error?.oclif?.exit).toBe(1)
      expect(mockDashboardFinalize).not.toHaveBeenCalled()
    })

    test('is skipped when the transform is interrupted', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      const originalProcessOn = process.on
      process.on = vi.fn((event, handler) => {
        if (event === 'SIGINT') (handler as () => void)()
        return originalProcessOn.call(process, event, handler)
      }) as unknown as typeof process.on

      try {
        await testCommand(CodemodCommand, ['dashboard'])

        expect(mockDashboardFinalize).not.toHaveBeenCalled()
      } finally {
        process.on = originalProcessOn
        process.removeAllListeners('SIGINT')
      }
    })

    test('reports a failed finalize step', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})
      mockDashboardFinalize.mockRejectedValue(new Error('Could not upgrade sanity'))

      const {error} = await testCommand(CodemodCommand, ['dashboard'])

      expect(error?.message).toContain('Could not upgrade sanity')
      expect(error?.oclif?.exit).toBe(1)
    })
  })

  describe('--json', () => {
    let exitCode: typeof process.exitCode
    beforeEach(() => {
      exitCode = process.exitCode
    })
    afterEach(() => {
      process.exitCode = exitCode
    })

    test('prints one JSON document with what prepare and finalize return', async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockImplementation(async ({output}) => {
        output.log('For humans only')
        return {options: {}, paths: ['/project/sanity.cli.ts'], result: {asked: 'nothing'}}
      })
      mockDashboardFinalize.mockResolvedValue({result: {changed: 1}})

      const {error, stdout} = await testCommand(CodemodCommand, ['dashboard', '--dry', '--json'])

      expect(error?.oclif?.exit ?? 0).toBe(0)
      expect(JSON.parse(stdout)).toEqual({
        codemod: 'dashboard',
        dry: true,
        finalize: {changed: 1},
        prepare: {asked: 'nothing'},
        status: 'completed',
      })
      // jscodeshift's own report goes to stderr, so stdout stays parseable
      expect(spawnMock.mock.calls[0][2]).toEqual({
        stdio: ['inherit', process.stderr, process.stderr],
      })
    })

    test('tells the hooks not to prompt', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      await testCommand(CodemodCommand, ['dashboard', '--json'])

      for (const hook of [mockDashboardPrepare, mockDashboardFinalize]) {
        expect(hook).toHaveBeenCalledWith(expect.objectContaining({interactive: false, json: true}))
      }
    })

    test('reports a stop as needing input, and changes nothing', async () => {
      const {spawnMock} = setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({
        options: {},
        paths: [],
        result: {questions: ['slug']},
        stop: 'Pass --option slug=<slug>.',
      })

      const {stdout} = await testCommand(CodemodCommand, ['dashboard', '--json'])

      // In JSON mode the exit code is set rather than thrown, so the document is all stdout has
      expect(process.exitCode).toBe(2)
      expect(JSON.parse(stdout)).toEqual({
        codemod: 'dashboard',
        dry: false,
        error: 'Pass --option slug=<slug>.',
        prepare: {questions: ['slug']},
        status: 'needs-input',
      })
      expect(spawnMock).not.toHaveBeenCalled()
      expect(mockDashboardFinalize).not.toHaveBeenCalled()
    })

    test('reports a failed finalize step with what it returned', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({
        options: {},
        paths: ['/project/sanity.cli.ts'],
        result: {asked: 'nothing'},
      })
      mockDashboardFinalize.mockRejectedValueOnce(
        new CodeModFinalizeError('Could not upgrade sanity', {reportFile: 'report.json'}),
      )

      const {stdout} = await testCommand(CodemodCommand, ['dashboard', '--json'])

      expect(process.exitCode).toBe(1)
      expect(JSON.parse(stdout)).toEqual({
        codemod: 'dashboard',
        dry: false,
        error: 'Could not upgrade sanity',
        finalize: {reportFile: 'report.json'},
        prepare: {asked: 'nothing'},
        status: 'failed',
      })
    })

    test('reports a failed finalize step without a result as just the error', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})
      mockDashboardFinalize.mockRejectedValueOnce(new Error('Could not upgrade sanity'))

      const {stdout} = await testCommand(CodemodCommand, ['dashboard', '--json'])

      expect(JSON.parse(stdout)).toEqual({
        codemod: 'dashboard',
        dry: false,
        error: 'Could not upgrade sanity',
        status: 'failed',
      })
    })

    test('reports a failed transform', async () => {
      setupBasicMocks({exitCode: 1})
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

      const {stdout} = await testCommand(CodemodCommand, ['dashboard', '--json'])

      expect(process.exitCode).toBe(1)
      expect(JSON.parse(stdout)).toMatchObject({
        error: expect.stringContaining('The transform failed on at least one file (exit code 1)'),
        status: 'failed',
      })
    })
  })

  describe('telemetry', () => {
    let exitCode: typeof process.exitCode
    beforeEach(() => {
      exitCode = process.exitCode
    })
    afterEach(() => {
      process.exitCode = exitCode
    })

    test('logs a completed run by its registered name, and how it was run', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})
      const {run, trace} = mockTrace()

      await testCommand(CodemodCommand, ['DASHBOARD', '--dry', '--json'], {mocks: {trace}})

      expect(trace).toHaveBeenCalledWith(CodemodRunTrace)
      expect(run.log).toHaveBeenCalledWith({
        codemod: 'dashboard',
        dry: true,
        durationSeconds: expect.any(Number),
        mode: 'json',
        outcome: 'completed',
        stage: 'finalize',
      })
      expect(run.complete).toHaveBeenCalledOnce()
      expect(run.error).not.toHaveBeenCalled()
    })

    test('logs a run that stopped for answers as needing input', async () => {
      setupBasicMocks()
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: [], stop: 'Pass --option slug.'})
      const {run, trace} = mockTrace()

      await testCommand(CodemodCommand, ['dashboard', '--json'], {mocks: {trace}})

      expect(run.log).toHaveBeenCalledWith(
        expect.objectContaining({outcome: 'needs-input', stage: 'prepare'}),
      )
      expect(run.complete).toHaveBeenCalledOnce()
    })

    test('logs a failed transform as an error', async () => {
      setupBasicMocks({exitCode: 1})
      mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})
      const {run, trace} = mockTrace()

      await testCommand(CodemodCommand, ['dashboard', '--json'], {mocks: {trace}})

      expect(run.log).toHaveBeenCalledWith(
        expect.objectContaining({outcome: 'failed', stage: 'transform'}),
      )
      expect(run.error).toHaveBeenCalledOnce()
      expect(run.complete).not.toHaveBeenCalled()
    })
  })

  test('stops with a usage error when prepare stops the run', async () => {
    const {spawnMock} = setupBasicMocks()
    mockDashboardPrepare.mockResolvedValue({options: {}, paths: [], stop: 'Pass --option slug.'})

    const {error} = await testCommand(CodemodCommand, ['dashboard'])

    expect(error?.message).toContain('Pass --option slug.')
    expect(error?.oclif?.exit).toBe(2)
    expect(spawnMock).not.toHaveBeenCalled()
  })

  test('tells the hooks whether they may prompt', async () => {
    setupBasicMocks()
    mockDashboardPrepare.mockResolvedValue({options: {}, paths: ['/project/sanity.cli.ts']})

    await testCommand(CodemodCommand, ['dashboard'])

    expect(mockDashboardPrepare).toHaveBeenCalledWith(
      expect.objectContaining({interactive: expect.any(Boolean), json: false}),
    )
  })

  describe('react-icons verification', () => {
    test('runs verification for reactIconsV3 codemod', async () => {
      const {spawnMock} = setupBasicMocks()

      await testCommand(CodemodCommand, ['reactIconsV3'])

      expect(mockGetLocalPackageVersion).toHaveBeenCalledWith('react-icons', process.cwd())
      expect(spawnMock).toHaveBeenCalled()
    })

    test.each([
      {
        description: 'throws error when react-icons is not found',
        expectedError: 'Could not find react-icons declared as dependency in package.json',
        version: undefined,
      },
      {
        description: 'throws error when react-icons version is below 3.0.0',
        expectedError: 'react-icons declared in package.json dependencies is lower than 3.0.0',
        version: '2.8.0',
      },
    ])('$description', async ({expectedError, version}) => {
      mockGetLocalPackageVersion.mockResolvedValue(version ?? null)

      const {error} = await testCommand(CodemodCommand, ['reactIconsV3'])

      expect(error?.message).toContain(expectedError)
      expect(error?.oclif?.exit).toBe(1)
    })
  })

  describe('process management', () => {
    test.each([0, 1])(
      'exits with code %i once jscodeshift closes asynchronously',
      async (exitCode) => {
        const {childProcess} = setupBasicMocks()
        childProcess.on.mockImplementation((event, cb) => {
          if (event === 'close') setImmediate(() => cb(exitCode))
        })

        const {error} = await testCommand(CodemodCommand, ['partsTypeDirective'])

        expect(error?.oclif?.exit ?? 0).toBe(exitCode)
      },
    )

    test('handles child process exit with non-zero code', async () => {
      setupBasicMocks({exitCode: 1})

      const {error} = await testCommand(CodemodCommand, ['partsTypeDirective'])

      expect(error?.oclif?.exit).toBe(1)
    })

    test('handles SIGINT signal by killing child process', async () => {
      const {killMock} = setupBasicMocks()

      const originalProcessOn = process.on
      const processOnMock = vi.fn((event, handler) => {
        if (event === 'SIGINT') {
          // Immediately call the handler to simulate SIGINT
          ;(handler as () => void)()
        }
        return originalProcessOn.call(process, event, handler)
      })
      process.on = processOnMock as unknown as typeof process.on

      try {
        const {error} = await testCommand(CodemodCommand, ['partsTypeDirective'])

        expect(killMock).toHaveBeenCalledWith(2)
        expect(error?.oclif?.exit).toBe(0)
      } finally {
        process.on = originalProcessOn
        process.removeAllListeners('SIGINT')
      }
    })
  })
})
