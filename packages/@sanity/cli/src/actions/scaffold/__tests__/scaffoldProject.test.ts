import {mkdtemp, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {beforeEach, describe, expect, test, vi} from 'vitest'

import {isStudioScaffoldTargetAvailable, scaffoldProject} from '../scaffoldProject.js'

const mockWriteFileSync = vi.hoisted(() => vi.fn())
const mockDetectFrameworkRecord = vi.hoisted(() => vi.fn())
const mockDirIsEmptyOrNonExistent = vi.hoisted(() => vi.fn())
const mockGetProjectDefaults = vi.hoisted(() => vi.fn())
const mockInitStudio = vi.hoisted(() => vi.fn())
const mockResolvePackageManager = vi.hoisted(() => vi.fn())
const mockCreateFrontend = vi.hoisted(() => vi.fn())
const mockInstallFrontendDeps = vi.hoisted(() => vi.fn())
const mockSetupMCP = vi.hoisted(() => vi.fn())

vi.mock('node:fs', () => ({writeFileSync: mockWriteFileSync}))
vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: mockDetectFrameworkRecord,
}))
vi.mock('../../../util/dirIsEmptyOrNonExistent.js', () => ({
  dirIsEmptyOrNonExistent: mockDirIsEmptyOrNonExistent,
}))
vi.mock('../../../util/getProjectDefaults.js', () => ({
  getProjectDefaults: mockGetProjectDefaults,
}))
vi.mock('../../init/initStudio.js', () => ({initStudio: mockInitStudio}))
vi.mock('../../mcp/setupMCP.js', () => ({setupMCP: mockSetupMCP}))
vi.mock('../../init/resolvePackageManager.js', () => ({
  resolvePackageManager: mockResolvePackageManager,
}))
vi.mock('../createFrontend.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../createFrontend.js')>()),
  createFrontend: mockCreateFrontend,
  installFrontendDeps: mockInstallFrontendDeps,
}))

const trace = {
  complete: vi.fn(),
  error: vi.fn(),
  log: vi.fn(),
  start: vi.fn(),
}
const telemetry = {trace: vi.fn(() => trace)} as never
const output = {log: vi.fn(), warn: vi.fn()}
const mcpSkipped = {
  alreadyConfiguredEditors: [],
  configuredEditors: [],
  detectedEditors: [],
  skillsToInstall: [],
  skipped: true,
}

const options = {
  dataset: 'production',
  displayName: 'My Project',
  output: output as never,
  projectId: 'abc123',
  telemetry,
  token: 'sk-token',
  workDir: '/tmp/project',
}
const studioEnvContents = [
  '# Added by `sanity new`. Keep this file out of git: it holds a live project token.',
  'SANITY_AUTH_TOKEN="sk-token"',
  'SANITY_DATASET="production"',
  'SANITY_PROJECT_ID="abc123"',
  '',
].join('\n')
const frontendEnvContents = [
  '# Added by `sanity new`. Keep this file out of git: it holds the project ID and dataset.',
  'NEXT_PUBLIC_SANITY_DATASET="production"',
  'NEXT_PUBLIC_SANITY_PROJECT_ID="abc123"',
  '',
].join('\n')

beforeEach(() => {
  vi.clearAllMocks()
  mockDetectFrameworkRecord.mockResolvedValue(undefined)
  mockDirIsEmptyOrNonExistent.mockResolvedValue(true)
  mockGetProjectDefaults.mockResolvedValue({projectName: 'My Project'})
  mockInitStudio.mockResolvedValue(undefined)
  mockResolvePackageManager.mockResolvedValue('npm')
  mockCreateFrontend.mockResolvedValue(undefined)
  mockInstallFrontendDeps.mockResolvedValue(undefined)
  mockSetupMCP.mockResolvedValue(mcpSkipped)
})

describe('scaffoldProject', () => {
  test('treats an existing Studio file as unavailable', async () => {
    const workDir = await mkdtemp(path.join(tmpdir(), 'sanity-new-'))

    try {
      await writeFile(path.join(workDir, 'sanity'), 'not a directory')

      await expect(isStudioScaffoldTargetAvailable(workDir)).resolves.toBe(false)
      expect(mockDirIsEmptyOrNonExistent).not.toHaveBeenCalled()
    } finally {
      await rm(workDir, {force: true, recursive: true})
    }
  })

  test('refuses a non-empty Studio target before writing files', async () => {
    mockDirIsEmptyOrNonExistent.mockResolvedValue(false)

    await expect(scaffoldProject(options)).rejects.toThrow('./sanity is not an empty directory')

    expect(mockInitStudio).not.toHaveBeenCalled()
    expect(mockWriteFileSync).not.toHaveBeenCalled()
  })

  test('creates a Studio and Next.js frontend with identical env files', async () => {
    await expect(scaffoldProject(options)).resolves.toMatchObject({
      frontendDependenciesInstalled: true,
      frontendPackageManager: 'npm',
      frontendPath: path.join(options.workDir, 'web'),
      studioPath: path.join(options.workDir, 'sanity'),
    })

    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetName: 'production',
        outputPath: path.join(options.workDir, 'sanity'),
        preclaim: true,
        projectId: 'abc123',
      }),
    )
    expect(mockCreateFrontend).toHaveBeenCalledWith(
      expect.objectContaining({dirName: 'web', packageManager: 'npm'}),
    )
    expect(mockInstallFrontendDeps).toHaveBeenCalled()
    expect(mockWriteFileSync).toHaveBeenCalledWith(
      path.join(options.workDir, 'sanity', '.env.local'),
      studioEnvContents,
      'utf8',
    )
    expect(mockWriteFileSync).toHaveBeenCalledWith(
      path.join(options.workDir, 'web', '.env.local'),
      frontendEnvContents,
      'utf8',
    )
  })

  test('skips MCP setup unless asked', async () => {
    await scaffoldProject(options)

    expect(mockSetupMCP).toHaveBeenCalledWith(expect.objectContaining({mode: 'skip'}))
    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        mcpConfigured: [],
        options: expect.objectContaining({mcpMode: 'skip'}),
      }),
    )
  })

  test('adds the MCP server to detected editors and says it works after claiming', async () => {
    mockSetupMCP.mockResolvedValue({
      ...mcpSkipped,
      configuredEditors: ['Cursor'],
      detectedEditors: ['Cursor'],
      skipped: false,
    })

    await scaffoldProject({...options, mcpMode: 'auto'})

    expect(mockSetupMCP).toHaveBeenCalledWith(expect.objectContaining({mode: 'auto'}))
    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({mcpConfigured: ['Cursor']}),
    )
    expect(output.log).toHaveBeenCalledWith('Sanity MCP can reach this project once it is claimed.')
    expect(trace.log).toHaveBeenCalledWith({
      configuredEditors: ['Cursor'],
      detectedEditors: ['Cursor'],
      skipped: false,
      step: 'mcpSetup',
    })
  })

  test('keeps scaffolding when MCP setup fails', async () => {
    mockSetupMCP.mockRejectedValue(new Error('disk full'))

    await expect(scaffoldProject({...options, mcpMode: 'auto'})).resolves.toMatchObject({
      studioPath: path.join(options.workDir, 'sanity'),
    })
    expect(output.warn).toHaveBeenCalledWith(expect.stringContaining('disk full'))
    expect(mockInitStudio).toHaveBeenCalledWith(expect.objectContaining({mcpConfigured: []}))
  })

  test('stops when the MCP prompt is cancelled', async () => {
    const cancelled = Object.assign(new Error('User force closed the prompt'), {
      name: 'ExitPromptError',
    })
    mockSetupMCP.mockRejectedValue(cancelled)

    await expect(scaffoldProject({...options, mcpMode: 'prompt'})).rejects.toThrow(cancelled)
    expect(mockInitStudio).not.toHaveBeenCalled()
  })

  test('leaves a detected frontend unchanged', async () => {
    mockDetectFrameworkRecord.mockResolvedValue({
      name: 'Nuxt',
      slug: 'nuxtjs',
    })

    await expect(scaffoldProject(options)).resolves.toMatchObject({
      detectedFramework: 'Nuxt',
      studioPath: path.join(options.workDir, 'sanity'),
    })
    expect(mockCreateFrontend).not.toHaveBeenCalled()
    expect(mockWriteFileSync).toHaveBeenCalledTimes(1)
  })

  test('returns a typed recovery when frontend creation fails', async () => {
    const {FrontendScaffoldError} = await import('../createFrontend.js')
    mockCreateFrontend.mockRejectedValue(new FrontendScaffoldError('create-next-app failed'))

    await expect(scaffoldProject(options)).resolves.toMatchObject({
      frontendCreationError: 'create-next-app failed',
      frontendPackageManager: 'npm',
    })
    expect(mockWriteFileSync).toHaveBeenCalledTimes(1)
  })

  test('returns a typed dependency recovery state', async () => {
    const {FrontendScaffoldError} = await import('../createFrontend.js')
    mockInstallFrontendDeps.mockRejectedValue(new FrontendScaffoldError('next-sanity failed'))

    await expect(scaffoldProject(options)).resolves.toMatchObject({
      frontendDependenciesInstalled: false,
      frontendDependencyError: 'next-sanity failed',
    })
  })

  test('reports a Studio env write failure after Studio scaffolding', async () => {
    mockWriteFileSync.mockImplementationOnce(() => {
      throw new Error('read-only filesystem')
    })

    await expect(scaffoldProject(options)).rejects.toThrow(
      'Studio scaffold completed, but writing ./sanity/.env.local failed: read-only filesystem',
    )
    expect(mockCreateFrontend).not.toHaveBeenCalled()
  })

  test('reports a website env write failure after website scaffolding', async () => {
    mockWriteFileSync
      .mockImplementationOnce(() => undefined)
      .mockImplementationOnce(() => {
        throw new Error('read-only filesystem')
      })

    await expect(scaffoldProject(options)).rejects.toThrow(
      'Website scaffold completed, but writing ./web/.env.local failed: read-only filesystem',
    )
    expect(mockCreateFrontend).toHaveBeenCalled()
    expect(mockInstallFrontendDeps).not.toHaveBeenCalled()
  })

  test('reports next-sanity as pending when package installation is manual', async () => {
    mockResolvePackageManager.mockResolvedValue('manual')

    await expect(scaffoldProject(options)).resolves.toMatchObject({
      frontendDependenciesInstalled: false,
      frontendPackageManager: 'manual',
    })
    expect(mockInstallFrontendDeps).not.toHaveBeenCalled()
  })
})
