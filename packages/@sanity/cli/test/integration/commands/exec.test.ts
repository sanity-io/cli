import {type SpawnOptions} from 'node:child_process'
import {copyFile, mkdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'

import {setCliUserConfig} from '@sanity/cli-core'
import {testCommand, testFixture} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {ExecCommand} from '../../../src/commands/exec.js'

// TODO: These integration tests time out on Windows + Node 24. The same tests pass on Ubuntu and
// macOS across Node 20, 22, 24, and 26, so this is likely a Windows-specific flake. Investigate and
// remove this skip once the root cause is identified.
const isWindowsNode24OrUp =
  process.platform === 'win32' &&
  (process.versions.node.startsWith('24') || process.versions.node.startsWith('26'))

// Environment vars to set in setupTestAuth
const TEST_TOKEN = process.env.SANITY_API_TOKEN?.trim()
const TEST_CONFIG_DIR = join(tmpdir(), 'sanity-cli-test-exec')
const TEST_CONFIG_PATH = join(TEST_CONFIG_DIR, 'config.json')

const fixtureDir = resolve(import.meta.dirname, '../../__fixtures__')

// Mock spawn to capture output instead of inheriting
vi.mock('node:child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:child_process')>()
  return {
    ...actual,
    spawn: (command: string, args: string[], options: SpawnOptions) => {
      // Change stdio from 'inherit' to 'pipe' so we can capture output
      const proc = actual.spawn(command, args, {
        ...options,
        stdio: ['inherit', 'pipe', 'pipe'],
      })

      // Forward to process.stdout/stderr so testCommand captures it
      proc.stdout?.pipe(process.stdout)
      proc.stderr?.pipe(process.stderr)

      return proc
    },
  }
})

// Helper to set up test authentication config
async function setupTestAuth(token: string): Promise<{cleanup: () => Promise<void>}> {
  await mkdir(TEST_CONFIG_DIR, {recursive: true})

  // Use cli-core's setCliUserConfig to write token to config file
  // Temporarily point config path to test location via stubEnv
  vi.stubEnv('SANITY_CLI_CONFIG_PATH', TEST_CONFIG_PATH)

  await setCliUserConfig('authToken', token)

  return {cleanup: () => rm(TEST_CONFIG_DIR, {force: true, recursive: true})}
}

describe('#exec', {timeout: 15 * 1000}, () => {
  test('shows an error for invalid flags', {timeout: 30_000}, async () => {
    const exampleDir = await testFixture('basic-studio')
    process.chdir(exampleDir)

    const scriptPath = join(exampleDir, 'test-script.ts')
    await copyFile(join(fixtureDir, 'exec-script.ts'), scriptPath)

    const {error} = await testCommand(ExecCommand, [scriptPath, '--invalid'])

    expect(error?.message).toContain('Nonexistent flag: --invalid')
  })

  test('validates that script argument is required', async () => {
    const {error} = await testCommand(ExecCommand, [])

    expect(error?.message).toContain('Missing 1 required arg')
    expect(error?.message).toContain('script')
  })

  test('validates that script file exists', async () => {
    const {error} = await testCommand(ExecCommand, ['non-existent-script.ts'])

    expect(error?.message).toContain('No file found at')
  })

  describe('integration tests', () => {
    // Test example and fixture directory paths
    let exampleDir: string
    let scriptPath: string
    beforeEach(async () => {
      exampleDir = await testFixture('basic-studio')
      process.chdir(exampleDir)

      scriptPath = join(exampleDir, 'test-script.ts')
      await copyFile(join(fixtureDir, 'exec-script.ts'), scriptPath)
    })

    afterEach(() => {
      vi.unstubAllEnvs()
    })

    test.skipIf(isWindowsNode24OrUp)('executes script successfully', async (t) => {
      const {error, stderr, stdout} = await testCommand(ExecCommand, [
        scriptPath,
        '--',
        '--dry-run',
        'positional-argument',
      ])
      // output stdout and stderr to help diagnose the failure
      t.onTestFailed(() => {
        // eslint-disable-next-line no-console
        console.log(stdout)
        // eslint-disable-next-line no-console
        console.warn(stderr)
      })

      if (error) throw error

      // Parse the JSON output
      const data = JSON.parse(stdout.trim())
      expect(data.success).toBe(true)
      expect(data.env.SANITY_BASE_PATH).toBe(exampleDir)
      expect(data.argv).toEqual([process.argv[0], scriptPath, '--dry-run', 'positional-argument'])
    })

    test.skipIf(isWindowsNode24OrUp)(
      'preserves the order of duplicate script arguments',
      async (t) => {
        const argumentBeforeSeparator = 'before-separator'
        const scriptArguments = ['--alias', 'prod', '--tag', 'prod', '--name', 'x']
        const {error, stderr, stdout} = await testCommand(ExecCommand, [
          scriptPath,
          argumentBeforeSeparator,
          '--',
          ...scriptArguments,
        ])
        t.onTestFailed(() => {
          // eslint-disable-next-line no-console
          console.log(stdout)
          // eslint-disable-next-line no-console
          console.warn(stderr)
        })

        if (error) throw error

        const data = JSON.parse(stdout.trim())
        expect(data.argv).toEqual([
          process.argv[0],
          scriptPath,
          argumentBeforeSeparator,
          ...scriptArguments,
        ])
      },
    )

    test.skipIf(isWindowsNode24OrUp)(
      'does not forward the script path when the separator precedes it',
      async (t) => {
        const {error, stderr, stdout} = await testCommand(ExecCommand, ['--', scriptPath])
        t.onTestFailed(() => {
          // eslint-disable-next-line no-console
          console.log(stdout)
          // eslint-disable-next-line no-console
          console.warn(stderr)
        })

        if (error) throw error

        const data = JSON.parse(stdout.trim())
        expect(data.argv).toEqual([process.argv[0], scriptPath])
      },
    )

    test.skipIf(isWindowsNode24OrUp)('resolves TypeScript path aliases', async (t) => {
      await mkdir(join(exampleDir, 'test-alias'))
      await writeFile(
        join(exampleDir, 'test-alias', 'value.ts'),
        "export const value = 'resolved'\n",
      )
      await writeFile(
        join(exampleDir, 'tsconfig.json'),
        JSON.stringify({compilerOptions: {baseUrl: '.', paths: {'@test/*': ['./test-alias/*']}}}),
      )
      await writeFile(
        scriptPath,
        "import {value} from '@test/value'\n\nconsole.log(JSON.stringify({value}))\n",
      )

      const {error, stderr, stdout} = await testCommand(ExecCommand, [scriptPath])
      t.onTestFailed(() => {
        // eslint-disable-next-line no-console
        console.log(stdout)
        // eslint-disable-next-line no-console
        console.warn(stderr)
      })

      if (error) throw error

      expect(JSON.parse(stdout.trim())).toEqual({value: 'resolved'})
    })

    test.skipIf(isWindowsNode24OrUp)(
      'allows dynamic import after top-level evaluation in a floating-promise script',
      async (t) => {
        await copyFile(join(fixtureDir, 'exec-floating-promise-script.ts'), scriptPath)

        const {error, stderr, stdout} = await testCommand(ExecCommand, [scriptPath])
        // output stdout and stderr to help diagnose the failure
        t.onTestFailed(() => {
          // eslint-disable-next-line no-console
          console.log(stdout)
          // eslint-disable-next-line no-console
          console.warn(stderr)
        })

        if (error) throw error

        // Parse the JSON output
        const data = JSON.parse(stdout.trim())
        expect(data.success).toBe(true)
        expect(data.hasGetCliClient).toBe(true)
      },
    )

    test.skipIf(isWindowsNode24OrUp)('executes CommonJS scripts that use require', async (t) => {
      const cjsScriptPath = join(exampleDir, 'test-script.cjs')
      await copyFile(join(fixtureDir, 'exec-cjs-script.cjs'), cjsScriptPath)

      const {error, stderr, stdout} = await testCommand(ExecCommand, [
        cjsScriptPath,
        '--',
        '--dry-run',
      ])
      t.onTestFailed(() => {
        // eslint-disable-next-line no-console
        console.log(stdout)
        // eslint-disable-next-line no-console
        console.warn(stderr)
      })

      if (error) throw error

      const data = JSON.parse(stdout.trim())
      expect(data.success).toBe(true)
      expect(data.joined).toBe(join('a', 'b'))
      expect(data.argv).toEqual([process.argv[0], cjsScriptPath, '--dry-run'])
    })

    test.skipIf(!TEST_TOKEN)('executes script with --with-user-token flag', async (t) => {
      if (!TEST_TOKEN) return // TypeScript guard

      // Set up test auth config with token
      const {cleanup} = await setupTestAuth(TEST_TOKEN)

      try {
        vi.stubEnv('SANITY_CLI_CONFIG_PATH', TEST_CONFIG_PATH)
        vi.stubEnv('SANITY_INTERNAL_ENV', 'staging')
        const {error, stderr, stdout} = await testCommand(ExecCommand, [
          scriptPath,
          '--with-user-token',
        ])
        // output stdout and stderr to help diagnose the failure
        t.onTestFailed(() => {
          // eslint-disable-next-line no-console
          console.log(stdout)
          // eslint-disable-next-line no-console
          console.warn(stderr)
        })

        if (error) throw error

        // Parse the JSON output
        const data = JSON.parse(stdout.trim())
        expect(data.success).toBe(true)
        expect(data.env.SANITY_BASE_PATH).toBe(exampleDir)
        expect(data.user.id).toBeDefined()
        expect(data.user.email).toBeDefined()
        expect(data.user.id).not.toBe('unknown')
        expect(data.user.email).not.toBe('unknown')
      } finally {
        // Clean up test config
        await cleanup()
      }
    })

    test.skipIf(isWindowsNode24OrUp)('executes script with --mock-browser-env flag', async (t) => {
      const {error, stderr, stdout} = await testCommand(ExecCommand, [
        scriptPath,
        '--mock-browser-env',
      ])
      // output stdout and stderr to help diagnose the failure
      t.onTestFailed(() => {
        // eslint-disable-next-line no-console
        console.log(stdout)
        // eslint-disable-next-line no-console
        console.warn(stderr)
      })

      if (error) throw error

      // Parse the JSON output
      const data = JSON.parse(stdout.trim())
      expect(data.success).toBe(true)
      // injected by mockBrowserEnvironment
      expect(data.browser.intersectionObserver).toBe(true)
      // injected by the command itself
      expect(data.env.SANITY_BASE_PATH).toBe(exampleDir)
    })
  })
})
