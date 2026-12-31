import {type Stats} from 'node:fs'
import {resolve} from 'node:path'

import {type Output} from '@sanity/cli-core'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {bootstrapRemoteTemplate} from '../bootstrapRemoteTemplate.js'

const mocks = vi.hoisted(() => ({
  applyEnvVariables: vi.fn(),
  createCorsOrigin: vi.fn(),
  createToken: vi.fn(),
  detectFrameworkRecord: vi.fn(),
  downloadAndExtractRepo: vi.fn(),
  getDefaultPortForFramework: vi.fn(),
  getEnvTemplateTokenRequirements: vi.fn(),
  getGitHubRawContentUrl: vi.fn(),
  getMonoRepo: vi.fn(),
  lstat: vi.fn<() => Promise<Pick<Stats, 'isDirectory' | 'isSymbolicLink'>>>(async () => ({
    isDirectory: () => true,
    isSymbolicLink: () => false,
  })),
  mkdir: vi.fn(),
  realpath: vi.fn(async (path: string) => path),
  spinner: vi.fn(),
  tryApplyPackageName: vi.fn(),
  tryGitInit: vi.fn(),
  updateInitialTemplateMetadata: vi.fn(),
  validateTemplate: vi.fn(),
}))

vi.mock('node:fs/promises', () => ({
  lstat: mocks.lstat,
  mkdir: mocks.mkdir,
  realpath: mocks.realpath,
}))

vi.mock('@sanity/template-validator', () => ({
  getMonoRepo: mocks.getMonoRepo,
  GitHubFileReader: vi.fn(),
  validateTemplate: mocks.validateTemplate,
}))

vi.mock('@vercel/frameworks', () => ({frameworks: []}))

vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: mocks.detectFrameworkRecord,
}))

vi.mock('@sanity/cli-core/ux', () => ({
  logSymbols: {success: '✔'},
  spinner: mocks.spinner,
}))

vi.mock('../../../services/cors.js', () => ({createCorsOrigin: mocks.createCorsOrigin}))
vi.mock('../../../services/tokens.js', () => ({createToken: mocks.createToken}))
vi.mock('../../../util/frameworkPort.js', () => ({
  getDefaultPortForFramework: mocks.getDefaultPortForFramework,
}))

vi.mock('../remoteTemplate.js', () => ({
  applyEnvVariables: mocks.applyEnvVariables,
  downloadAndExtractRepo: mocks.downloadAndExtractRepo,
  getEnvTemplateTokenRequirements: mocks.getEnvTemplateTokenRequirements,
  getGitHubRawContentUrl: mocks.getGitHubRawContentUrl,
  tryApplyPackageName: mocks.tryApplyPackageName,
}))

vi.mock('../git.js', () => ({tryGitInit: mocks.tryGitInit}))

vi.mock('../updateInitialTemplateMetadata.js', () => ({
  updateInitialTemplateMetadata: mocks.updateInitialTemplateMetadata,
}))

const mockOutput = {log: vi.fn(), warn: vi.fn()} as unknown as Output

const baseOpts = {
  output: mockOutput,
  outputPath: '/tmp/test-bootstrap',
  packageName: 'test-project',
  repoInfo: {
    branch: 'main',
    filePath: '',
    name: 'test-template',
    username: 'sanity-io',
  },
  variables: {
    autoUpdates: false,
    dataset: 'production',
    projectId: 'test-project-id',
    workbench: false,
  },
}

describe('bootstrapRemoteTemplate', () => {
  beforeEach(() => {
    mocks.applyEnvVariables.mockResolvedValue(undefined)
    mocks.createCorsOrigin.mockResolvedValue({})
    mocks.createToken.mockResolvedValue({token: 'test-token'})
    mocks.detectFrameworkRecord.mockResolvedValue(null)
    mocks.downloadAndExtractRepo.mockResolvedValue(0)
    mocks.getDefaultPortForFramework.mockReturnValue(3000)
    mocks.getEnvTemplateTokenRequirements.mockResolvedValue({read: false, write: false})
    mocks.getGitHubRawContentUrl.mockReturnValue(
      'https://raw.githubusercontent.com/sanity-io/test-template/main/',
    )
    mocks.getMonoRepo.mockResolvedValue(null)
    mocks.mkdir.mockResolvedValue(undefined)
    mocks.spinner.mockReturnValue({start: vi.fn().mockReturnThis(), succeed: vi.fn()})
    mocks.tryApplyPackageName.mockResolvedValue(undefined)
    mocks.updateInitialTemplateMetadata.mockResolvedValue(undefined)
    mocks.validateTemplate.mockResolvedValue({isValid: true})
  })

  afterEach(() => {
    vi.resetAllMocks()
  })

  describe('CORS origin setup', () => {
    test('adds CORS origin for a framework port that is not the Sanity default (3333)', async () => {
      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createCorsOrigin).toHaveBeenCalledOnce()
      expect(mocks.createCorsOrigin).toHaveBeenCalledWith({
        allowCredentials: true,
        origin: 'http://localhost:3000',
        projectId: 'test-project-id',
      })
    })

    test('does not add CORS origin for the Sanity default port (3333)', async () => {
      mocks.getDefaultPortForFramework.mockReturnValue(3333)

      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createCorsOrigin).not.toHaveBeenCalled()
    })

    test('does not add CORS origin twice when multiple packages resolve to the same port', async () => {
      mocks.getMonoRepo.mockResolvedValue(['app', 'studio'])
      mocks.getDefaultPortForFramework.mockReturnValue(3000)

      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createCorsOrigin).toHaveBeenCalledOnce()
    })

    test('adds distinct CORS origins for packages on different ports', async () => {
      mocks.getMonoRepo.mockResolvedValue(['frontend', 'backend'])
      mocks.getDefaultPortForFramework
        .mockReturnValueOnce(3000) // frontend
        .mockReturnValueOnce(8080) // backend

      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createCorsOrigin).toHaveBeenCalledTimes(2)
      expect(mocks.createCorsOrigin).toHaveBeenCalledWith(
        expect.objectContaining({origin: 'http://localhost:3000'}),
      )
      expect(mocks.createCorsOrigin).toHaveBeenCalledWith(
        expect.objectContaining({origin: 'http://localhost:8080'}),
      )
    })

    test('logs newly added CORS origins but not the pre-seeded default port', async () => {
      await bootstrapRemoteTemplate(baseOpts)

      const logCalls = vi.mocked(mockOutput.log).mock.calls.flat()
      expect(logCalls.some((msg) => msg.includes('localhost:3000'))).toBe(true)
      expect(logCalls.some((msg) => msg.includes('localhost:3333'))).toBe(false)
    })

    test('logs nothing for CORS when the only port is the pre-seeded default (3333)', async () => {
      mocks.getDefaultPortForFramework.mockReturnValue(3333)

      await bootstrapRemoteTemplate(baseOpts)

      const logCalls = vi.mocked(mockOutput.log).mock.calls.flat()
      expect(logCalls.some((msg) => msg.includes('CORS origins added'))).toBe(false)
    })
  })

  test('uses the requested output directory on Windows', async () => {
    const platform = process.platform
    Object.defineProperty(process, 'platform', {configurable: true, value: 'win32'})
    try {
      await bootstrapRemoteTemplate(baseOpts)
    } finally {
      Object.defineProperty(process, 'platform', {value: platform})
    }

    expect(mocks.realpath).not.toHaveBeenCalled()
    expect(mocks.downloadAndExtractRepo).toHaveBeenCalledWith(
      resolve(baseOpts.outputPath),
      baseOpts.repoInfo,
      undefined,
    )
  })

  test('warns when the archive contains links that were skipped', async () => {
    mocks.downloadAndExtractRepo.mockResolvedValueOnce(2)

    await bootstrapRemoteTemplate(baseOpts)
    expect(mockOutput.warn).toHaveBeenCalledWith(
      'Skipped file links while extracting the remote template.',
    )
  })

  test('skips missing workspace entries', async () => {
    mocks.getMonoRepo.mockResolvedValueOnce(['missing', 'studio'])
    mocks.lstat.mockRejectedValueOnce(
      Object.assign(new Error('Missing directory'), {code: 'ENOENT'}),
    )

    await bootstrapRemoteTemplate(baseOpts)
    expect(mocks.applyEnvVariables).toHaveBeenCalledTimes(1)
  })

  test('rejects linked workspace directories before checking for tokens', async () => {
    mocks.getMonoRepo.mockResolvedValueOnce(['studio'])
    mocks.lstat.mockResolvedValueOnce({isDirectory: () => false, isSymbolicLink: () => true})

    await expect(bootstrapRemoteTemplate(baseOpts)).rejects.toThrow(
      'must be a directory without links',
    )
    expect(mocks.getEnvTemplateTokenRequirements).not.toHaveBeenCalled()
  })

  test('rejects workspace packages outside the output directory', async () => {
    mocks.getMonoRepo.mockResolvedValueOnce(['../another-workspace'])

    await expect(bootstrapRemoteTemplate(baseOpts)).rejects.toThrow(
      'must be inside the project directory',
    )
    expect(mocks.createToken).not.toHaveBeenCalled()
    expect(mocks.applyEnvVariables).not.toHaveBeenCalled()
  })

  describe('template validation', () => {
    test('throws when the remote template fails validation', async () => {
      mocks.validateTemplate.mockResolvedValueOnce({
        errors: ['Missing sanity.config.ts', 'Missing package.json'],
        isValid: false,
      })

      await expect(bootstrapRemoteTemplate(baseOpts)).rejects.toThrow(
        'Missing sanity.config.ts\nMissing package.json',
      )
    })

    test('does not proceed to download when validation fails', async () => {
      mocks.validateTemplate.mockResolvedValueOnce({
        errors: ['Missing sanity.config.ts'],
        isValid: false,
      })

      await expect(bootstrapRemoteTemplate(baseOpts)).rejects.toThrow()

      expect(mocks.downloadAndExtractRepo).not.toHaveBeenCalled()
    })
  })

  describe('Git setup', () => {
    test('honors --no-git', async () => {
      await bootstrapRemoteTemplate({...baseOpts, git: false})

      expect(mocks.tryGitInit).not.toHaveBeenCalled()
    })

    test('writes env files before initializing Git with the requested commit message', async () => {
      await bootstrapRemoteTemplate({...baseOpts, git: 'first commit'})

      expect(mocks.applyEnvVariables).toHaveBeenCalledBefore(mocks.tryGitInit)
      expect(mocks.tryGitInit).toHaveBeenCalledWith(baseOpts.outputPath, 'first commit')
    })
  })

  describe('API token creation', () => {
    test('checks every env destination before creating tokens or CORS origins', async () => {
      mocks.getMonoRepo.mockResolvedValueOnce(['studio', 'app'])
      mocks.detectFrameworkRecord
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce({slug: 'nextjs'})
      mocks.getEnvTemplateTokenRequirements
        .mockResolvedValueOnce({read: true, write: false})
        .mockRejectedValueOnce(new Error('Cannot use a linked or non-regular template file'))

      await expect(bootstrapRemoteTemplate(baseOpts)).rejects.toThrow(
        'Cannot use a linked or non-regular template file',
      )

      expect(mocks.getEnvTemplateTokenRequirements).toHaveBeenNthCalledWith(
        1,
        resolve(baseOpts.outputPath, 'studio'),
        '.env',
      )
      expect(mocks.getEnvTemplateTokenRequirements).toHaveBeenNthCalledWith(
        2,
        resolve(baseOpts.outputPath, 'app'),
        '.env.local',
      )
      expect(mocks.createToken).not.toHaveBeenCalled()
      expect(mocks.createCorsOrigin).not.toHaveBeenCalled()
      expect(mocks.applyEnvVariables).not.toHaveBeenCalled()
    })

    test('creates a read token when the template requires one', async () => {
      mocks.getEnvTemplateTokenRequirements.mockResolvedValueOnce({read: true, write: false})
      mocks.detectFrameworkRecord.mockResolvedValueOnce({slug: 'nextjs'})

      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createToken).toHaveBeenCalledOnce()
      expect(mocks.createToken).toHaveBeenCalledWith(
        expect.objectContaining({roleNames: ['viewer']}),
      )
      expect(mocks.applyEnvVariables).toHaveBeenCalledWith(
        resolve(baseOpts.outputPath),
        expect.objectContaining({readToken: 'test-token'}),
        '.env.local',
      )
    })

    test('creates a write token when the template requires one', async () => {
      mocks.getEnvTemplateTokenRequirements.mockResolvedValueOnce({read: false, write: true})

      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createToken).toHaveBeenCalledOnce()
      expect(mocks.createToken).toHaveBeenCalledWith(
        expect.objectContaining({roleNames: ['editor']}),
      )
    })

    test('does not create any tokens when the template requires none', async () => {
      await bootstrapRemoteTemplate(baseOpts)

      expect(mocks.createToken).not.toHaveBeenCalled()
    })
  })
})
