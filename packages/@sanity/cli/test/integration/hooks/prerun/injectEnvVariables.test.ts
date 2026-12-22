import {mkdir, writeFile} from 'node:fs/promises'
import {join} from 'node:path'

import {testFixture, testHook} from '@sanity/cli-test'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {injectEnvVariables} from '../../../../src/hooks/prerun/injectEnvVariables.js'
import {getCommandAndConfig} from '../../../helpers/getCommandAndConfig.js'

// Finds the command to test, first loads the config and then finds the command

let originalEnv: Record<string, string>

describe('#injectEnvVariables', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
    originalEnv = {...process.env} as Record<string, string>
  })

  afterEach(() => {
    process.env = originalEnv
  })

  test('should inject env variables from studios', async () => {
    const cwd = await testFixture('basic-studio')
    process.chdir(cwd)

    await writeFile(
      join(cwd, '.env'),
      'SANITY_STUDIO_TEST_VAR=test\nDATABASE_URL=postgres://localhost\nNEXT_PUBLIC_SANITY_PROJECT_ID=test-project',
    )

    const {Command, config} = await getCommandAndConfig('learn')

    await testHook<'prerun'>(injectEnvVariables, {
      Command,
      config,
    })

    expect(process.env.SANITY_STUDIO_TEST_VAR).toBe('test')
    expect(process.env.DATABASE_URL).toBe('postgres://localhost')
    expect(process.env.NEXT_PUBLIC_SANITY_PROJECT_ID).toBe('test-project')
  })

  test('should inject env variables from apps', async () => {
    const cwd = await testFixture('basic-app')
    process.chdir(cwd)

    await writeFile(join(cwd, '.env'), 'SANITY_APP_TEST_VAR=test\nMY_CUSTOM_VAR=test2')

    const {Command, config} = await getCommandAndConfig('learn')

    await testHook<'prerun'>(injectEnvVariables, {
      Command,
      config,
    })

    expect(process.env.SANITY_APP_TEST_VAR).toBe('test')
    expect(process.env.MY_CUSTOM_VAR).toBe('test2')
  })

  test.each([
    {appEnabled: 'false', command: 'build', mode: 'production', target: 'studio'},
    {appEnabled: 'true', command: 'build', mode: 'production', target: 'nested'},
    {appEnabled: 'false', command: 'dev', mode: 'development', target: 'studio'},
    {appEnabled: 'true', command: 'dev', mode: 'development', target: 'nested'},
  ])('loads the $target environment for $command', async ({appEnabled, command, mode, target}) => {
    vi.stubEnv('NODE_ENV', 'test')
    vi.stubEnv('SANITY_ACTIVE_ENV', undefined)
    vi.stubEnv('VITE_USER_NODE_ENV', undefined)
    const cwd = await testFixture('basic-studio')
    const nested = join(cwd, 'nested')
    await mkdir(nested)
    await writeFile(join(cwd, `.env.${mode}`), 'SANITY_BUILD_TARGET=studio')
    await writeFile(
      join(nested, `.env.${mode}`),
      `SANITY_BUILD_TARGET=nested\nSANITY_NESTED_ONLY=nested\nAPP_ENABLED=${appEnabled}\nNODE_ENV=development`,
    )
    await writeFile(
      join(nested, 'sanity.cli.ts'),
      'export default process.env.APP_ENABLED === "true" ? {app: {entry: "./src/App"}} : {}',
    )
    process.chdir(nested)
    const {Command, config} = await getCommandAndConfig(command)

    const {error} = await testHook<'prerun'>(injectEnvVariables, {Command, config})

    if (error) throw error
    expect(process.env.SANITY_BUILD_TARGET).toBe(target)
    expect(process.env.SANITY_NESTED_ONLY).toBe(target === 'nested' ? 'nested' : undefined)
    expect(process.env.VITE_USER_NODE_ENV).toBe(target === 'nested' ? 'development' : undefined)
  })

  test.each(['basic-app', 'basic-studio'])(
    'fails the command when loading environment files fails in %s',
    async (fixture) => {
      const cwd = await testFixture(fixture)
      process.chdir(cwd)
      vi.stubEnv('SANITY_ACTIVE_ENV', 'local')
      const {Command, config} = await getCommandAndConfig('build')

      const {error} = await testHook<'prerun'>(injectEnvVariables, {Command, config})

      expect(error?.oclif?.exit).toBe(1)
      expect(error?.message).toContain('Failed to load environment files')
      expect(error?.message).toContain('"local" cannot be used as a mode name')
    },
  )

  test('should warn when running in production environment', async () => {
    const cwd = await testFixture('basic-studio')
    process.chdir(cwd)

    vi.stubEnv('SANITY_ACTIVE_ENV', 'production')

    const {Command, config} = await getCommandAndConfig('learn')

    const {stderr} = await testHook<'prerun'>(injectEnvVariables, {
      Command,
      config,
    })

    expect(stderr).toContain('Running in production environment')
  })

  test('should inject SANITY_INTERNAL_ENV from .env', async () => {
    const cwd = await testFixture('basic-studio')
    process.chdir(cwd)
    delete process.env.SANITY_INTERNAL_ENV

    await writeFile(join(cwd, '.env'), 'SANITY_INTERNAL_ENV=staging')

    const {Command, config} = await getCommandAndConfig('learn')

    await testHook<'prerun'>(injectEnvVariables, {
      Command,
      config,
    })

    expect(process.env.SANITY_INTERNAL_ENV).toBe('staging')
  })

  test('should not error when no project root is found', async () => {
    const cwd = await testFixture('basic-functions')
    process.chdir(cwd)

    const {Command, config} = await getCommandAndConfig('learn')

    const {error, stderr} = await testHook<'prerun'>(injectEnvVariables, {
      Command,
      config,
    })

    if (error) throw error
    expect(stderr).not.toContain('Error: No project root found')
  })
})
