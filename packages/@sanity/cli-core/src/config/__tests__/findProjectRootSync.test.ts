import {join} from 'node:path'

import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {runWithCliExecutionContext} from '../../executionContext'
import {getCliConfigSync} from '../cli/getCliConfigSync.js'
import {findProjectRootSync} from '../findProjectRootSync'

function convertToSystemPath(unixPath: string): string {
  if (process.platform === 'win32') {
    // Convert Unix path to Windows path
    // /mock/project/path' => C:\mock\project\path
    return `C:${unixPath.replaceAll('/', '\\')}`
  }
  return unixPath
}

// Mock node:fs since configPathsSync uses it directly
vi.mock('node:fs', async () => {
  const actual = await vi.importActual('node:fs')
  return {
    ...actual,
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
  }
})
vi.mock('../cli/getCliConfigSync.js', () => ({getCliConfigSync: vi.fn()}))

describe('findProjectRootSync', () => {
  const mockCwd = convertToSystemPath('/mock/project/path')

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCliConfigSync).mockReturnValue({})
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  test('finds a TypeScript studio config in the current directory', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.config.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.config.ts'),
      type: 'studio',
    })
  })

  test('finds a JavaScript studio config in the current directory', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.config.js')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.config.js'),
      type: 'studio',
    })
  })

  test('finds a TypeScript app config in the current directory', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.cli.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.cli.ts'),
      type: 'app',
    })
  })

  test('finds a JavaScript app config in the current directory', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.cli.js')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.cli.js'),
      type: 'app',
    })
  })

  test('prioritizes studio config over app config when both are in the same directory', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.config.ts') || path === join(mockCwd, 'sanity.cli.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.config.ts'),
      type: 'studio',
    })
  })

  test('recursively searches parent directories for config', async () => {
    const {existsSync} = await import('node:fs')
    const parentPath = convertToSystemPath('/mock/project')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(parentPath, 'sanity.config.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: parentPath,
      path: join(parentPath, 'sanity.config.ts'),
      type: 'studio',
    })
  })

  test.each([
    {app: {entry: './src/App'}, type: 'app'},
    {app: undefined, type: 'studio'},
  ])('resolves the $type when a CLI config is nested inside a studio', async ({app, type}) => {
    const {existsSync} = await import('node:fs')
    const studioRoot = convertToSystemPath('/mock/project')
    vi.mocked(getCliConfigSync).mockReturnValue({app})

    vi.mocked(existsSync).mockImplementation((path) => {
      return (
        path === join(studioRoot, 'sanity.config.ts') ||
        path === join(studioRoot, 'sanity.cli.ts') ||
        path === join(mockCwd, 'sanity.cli.ts')
      )
    })

    const result = findProjectRootSync(mockCwd)
    const directory = type === 'studio' ? studioRoot : mockCwd
    const filename = type === 'studio' ? 'sanity.config.ts' : 'sanity.cli.ts'
    expect(result).toEqual({
      directory,
      path: join(directory, filename),
      type,
    })
  })

  test('resolves a nested studio over an app in an ancestor directory', async () => {
    const {existsSync} = await import('node:fs')
    const appRoot = convertToSystemPath('/mock/project')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(appRoot, 'sanity.cli.ts') || path === join(mockCwd, 'sanity.config.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: mockCwd,
      path: join(mockCwd, 'sanity.config.ts'),
      type: 'studio',
    })
  })

  test('resolves a studio with a sibling app config from a subdirectory', async () => {
    const {existsSync} = await import('node:fs')
    const studioRoot = convertToSystemPath('/mock/project')

    vi.mocked(existsSync).mockImplementation((path) => {
      return (
        path === join(studioRoot, 'sanity.config.ts') || path === join(studioRoot, 'sanity.cli.ts')
      )
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: studioRoot,
      path: join(studioRoot, 'sanity.config.ts'),
      type: 'studio',
    })
  })

  test('recursively searches parent directories for app config', async () => {
    const {existsSync} = await import('node:fs')
    const parentPath = convertToSystemPath('/mock/project')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(parentPath, 'sanity.cli.ts')
    })

    const result = findProjectRootSync(mockCwd)
    expect(result).toEqual({
      directory: parentPath,
      path: join(parentPath, 'sanity.cli.ts'),
      type: 'app',
    })
  })

  test('throws error when multiple app config files are found', async () => {
    const {existsSync} = await import('node:fs')

    vi.mocked(existsSync).mockImplementation((path) => {
      return path === join(mockCwd, 'sanity.cli.ts') || path === join(mockCwd, 'sanity.cli.js')
    })

    expect(() => findProjectRootSync(mockCwd)).toThrow('Multiple app config files found')
  })

  test('throws error when no config is found', async () => {
    const {existsSync, readFileSync} = await import('node:fs')

    vi.mocked(existsSync).mockReturnValue(false)
    vi.mocked(readFileSync).mockReturnValue(JSON.stringify({root: false}))

    expect(() => findProjectRootSync(mockCwd)).toThrow('No project root found')
  })

  test('throws error when v2 studio root is found', async () => {
    const {existsSync, readFileSync} = await import('node:fs')

    vi.mocked(existsSync).mockReturnValue(false)
    vi.mocked(readFileSync).mockReturnValue(JSON.stringify({root: true}))

    expect(() => findProjectRootSync(mockCwd)).toThrow(
      `Found 'sanity.json' at ${convertToSystemPath('/mock/project/path')} - Sanity Studio < v3 is no longer supported`,
    )
  })

  test('throws without touching the filesystem when an execution context is active', async () => {
    const {existsSync} = await import('node:fs')

    // A config file is present, but the guard must reject before looking
    vi.mocked(existsSync).mockReturnValue(true)

    runWithCliExecutionContext({token: 'test-token'}, () => {
      expect(() => findProjectRootSync(mockCwd)).toThrow(
        'Project root resolution from the filesystem is disabled for programmatic invocations',
      )
    })

    expect(existsSync).not.toHaveBeenCalled()
  })
})
