import {afterEach, describe, expect, test, vi} from 'vitest'

import {doImport} from '../../doImport.js'
import {resolveLocalPackagePath} from '../../resolveLocalPackage.js'
import {getStudioEnvironmentVariables} from '../getStudioEnvironmentVariables.js'

vi.mock('../../doImport.js', () => ({doImport: vi.fn()}))
vi.mock('../../resolveLocalPackage.js', () => ({resolveLocalPackagePath: vi.fn()}))

const mockedDoImport = vi.mocked(doImport)
const mockedResolveLocalPackagePath = vi.mocked(resolveLocalPackagePath)

describe('getStudioEnvironmentVariables', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllEnvs()
  })

  test('loads the Studio-local sanity environment helper', async () => {
    const rootPath = '/project/studio'
    const sanityCliUrl = new URL('file:///project/studio/node_modules/sanity/lib/cli.js')
    const environment = {SANITY_STUDIO_DATASET: 'production'}
    const getEnvVars = vi.fn().mockResolvedValue(environment)
    mockedResolveLocalPackagePath.mockReturnValue(sanityCliUrl)
    mockedDoImport.mockResolvedValue({getStudioEnvironmentVariables: getEnvVars})

    await expect(getStudioEnvironmentVariables(rootPath)).resolves.toEqual(environment)
    expect(mockedResolveLocalPackagePath).toHaveBeenCalledWith('sanity/cli', rootPath)
    expect(mockedDoImport).toHaveBeenCalledWith(sanityCliUrl.href)
    expect(getEnvVars).toHaveBeenCalledWith(rootPath)
  })

  test('overlays SANITY_PUBLIC_ variables from process.env and aliases them to the legacy prefix', async () => {
    vi.stubEnv('SANITY_PUBLIC_API_HOST', 'https://api.example.com')
    vi.stubEnv('SANITY_PUBLIC_DATASET', 'staging')
    mockedResolveLocalPackagePath.mockReturnValue(new URL('file:///sanity/cli.js'))
    mockedDoImport.mockResolvedValue({
      getStudioEnvironmentVariables: vi.fn().mockResolvedValue({
        SANITY_STUDIO_DATASET: 'production',
        SANITY_STUDIO_ONLY_LEGACY: 'legacy',
      }),
    })

    await expect(getStudioEnvironmentVariables('/project')).resolves.toEqual({
      SANITY_PUBLIC_API_HOST: 'https://api.example.com',
      SANITY_PUBLIC_DATASET: 'staging',
      SANITY_STUDIO_API_HOST: 'https://api.example.com',
      SANITY_STUDIO_DATASET: 'staging',
      SANITY_STUDIO_ONLY_LEGACY: 'legacy',
    })
  })

  test('aliases SANITY_PUBLIC_ variables to SANITY_APP_ when requested', async () => {
    vi.stubEnv('SANITY_PUBLIC_API_HOST', 'https://api.example.com')
    mockedResolveLocalPackagePath.mockReturnValue(new URL('file:///sanity/cli.js'))
    mockedDoImport.mockResolvedValue({
      getStudioEnvironmentVariables: vi.fn().mockResolvedValue({}),
    })

    await expect(getStudioEnvironmentVariables('/project', 'SANITY_APP_')).resolves.toEqual({
      SANITY_APP_API_HOST: 'https://api.example.com',
      SANITY_PUBLIC_API_HOST: 'https://api.example.com',
    })
  })

  test('aliases SANITY_PUBLIC_ variables returned by sanity/cli', async () => {
    mockedResolveLocalPackagePath.mockReturnValue(new URL('file:///sanity/cli.js'))
    mockedDoImport.mockResolvedValue({
      getStudioEnvironmentVariables: vi.fn().mockResolvedValue({
        SANITY_PUBLIC_PROJECT_ID: 'abc123',
      }),
    })

    await expect(getStudioEnvironmentVariables('/project')).resolves.toEqual({
      SANITY_PUBLIC_PROJECT_ID: 'abc123',
      SANITY_STUDIO_PROJECT_ID: 'abc123',
    })
  })

  test('rejects a sanity/cli module without the environment helper', async () => {
    mockedResolveLocalPackagePath.mockReturnValue(new URL('file:///sanity/cli.js'))
    mockedDoImport.mockResolvedValue({})

    await expect(getStudioEnvironmentVariables('/project')).rejects.toThrow(
      'Expected `getStudioEnvironmentVariables` from `sanity/cli` to be a function',
    )
  })

  test('wraps import errors', async () => {
    mockedResolveLocalPackagePath.mockReturnValue(new URL('file:///sanity/cli.js'))
    mockedDoImport.mockRejectedValue(new Error('broken import'))

    await expect(getStudioEnvironmentVariables('/project')).rejects.toThrow(
      'Failed to import getStudioEnvironmentVariables from sanity/cli module: broken import',
    )
  })
})
