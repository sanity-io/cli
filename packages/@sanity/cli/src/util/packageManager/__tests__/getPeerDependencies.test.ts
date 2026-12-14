import {execa, type Result} from 'execa'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {getPeerDependencies} from '../getPeerDependencies.js'
import {getPartialEnvWithNpmPath} from '../packageManagerChoice.js'

vi.mock('execa', () => ({
  execa: vi.fn(),
}))

vi.mock('../packageManagerChoice.js', () => ({
  getPartialEnvWithNpmPath: vi.fn(),
}))

const mockExeca = vi.mocked(execa)
const mockGetPartialEnvWithNpmPath = vi.mocked(getPartialEnvWithNpmPath)

afterEach(() => {
  vi.clearAllMocks()
})

describe('getPeerDependencies', () => {
  const cwd = '/test/project'

  test('returns formatted peer dependencies from npm view output', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: JSON.stringify({
        next: '^16.0.0',
        react: '^19.0.0',
        'react-dom': '^19.0.0',
      }),
    } as unknown as Result)

    const result = await getPeerDependencies('next-sanity@13', cwd)

    expect(mockExeca).toHaveBeenCalledWith(
      'npm',
      ['view', 'next-sanity@13', 'peerDependencies', '--json'],
      {cwd, encoding: 'utf8', env: {PATH: '/mock/path'}},
    )
    expect(result).toEqual(['next@^16.0.0', 'react@^19.0.0', 'react-dom@^19.0.0'])
  })

  test('uses the highest version when the range matches several', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: JSON.stringify([
        {react: '^19.2.3', sanity: '^5.29.0'},
        {react: '^19.2.3', sanity: '^5.29.0 || ^6.0.0 || ^7.0.0-0'},
      ]),
    } as unknown as Result)

    const result = await getPeerDependencies('next-sanity@13', cwd)

    expect(result).toEqual(['react@^19.2.3', 'sanity@^5.29.0 || ^6.0.0 || ^7.0.0-0'])
  })

  test('returns empty array when package has no peer dependencies', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: '{}',
    } as unknown as Result)

    const result = await getPeerDependencies('some-package@1', cwd)

    expect(result).toEqual([])
  })

  test('returns empty array when npm view returns null', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: 'null',
    } as unknown as Result)

    const result = await getPeerDependencies('some-package@1', cwd)

    expect(result).toEqual([])
  })

  test('returns empty array when npm view returns empty stdout', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: '',
    } as unknown as Result)

    const result = await getPeerDependencies('some-package@1', cwd)

    expect(result).toEqual([])
  })

  test('throws error when npm view fails', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockRejectedValueOnce(new Error('npm view failed'))

    await expect(getPeerDependencies('bad-package@1', cwd)).rejects.toThrow(
      'Failed to resolve peer dependencies for bad-package@1',
    )
  })

  test('throws error when npm view returns invalid JSON', async () => {
    mockGetPartialEnvWithNpmPath.mockReturnValue({PATH: '/mock/path'})
    mockExeca.mockResolvedValueOnce({
      stdout: 'npm WARN some warning\n{invalid json',
    } as unknown as Result)

    await expect(getPeerDependencies('bad-package@1', cwd)).rejects.toThrow(
      'Failed to resolve peer dependencies for bad-package@1',
    )
  })
})
