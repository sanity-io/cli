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
    {appEnabled: 'false', nestedOnly: undefined, target: 'studio'},
    {appEnabled: 'true', nestedOnly: 'nested', target: 'nested'},
  ])(
    'loads the selected build environment from $target',
    async ({appEnabled, nestedOnly, target}) => {
      const cwd = await testFixture('basic-studio')
      const nested = join(cwd, 'nested')
      await mkdir(nested)
      await writeFile(join(cwd, '.env.production'), 'SANITY_BUILD_TARGET=studio')
      await writeFile(
        join(nested, '.env.production'),
        `SANITY_BUILD_TARGET=nested\nSANITY_NESTED_ONLY=nested\nAPP_ENABLED=${appEnabled}`,
      )
      await writeFile(
        join(nested, 'sanity.cli.ts'),
        'export default process.env.APP_ENABLED === "true" ? {app: {entry: "./src/App"}} : {}',
      )
      process.chdir(nested)
      const {Command, config} = await getCommandAndConfig('build')

      const {error} = await testHook<'prerun'>(injectEnvVariables, {Command, config})

      if (error) throw error
      expect(process.env.SANITY_BUILD_TARGET).toBe(target)
      expect(process.env.SANITY_NESTED_ONLY).toBe(nestedOnly)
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
