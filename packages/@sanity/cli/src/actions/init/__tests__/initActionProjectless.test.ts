/**
 * Setting up a Studio without an account: a temporary (unclaimed) project, or no project at all.
 * Collaborators around the setup choice are mocked; `initAction`'s own control flow is real.
 */
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {input, select} from '@sanity/cli-core/ux'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {FrontendScaffoldError} from '../../scaffold/createFrontend.js'
import {initAction} from '../initAction.js'
import {InitError} from '../initError.js'
import {flagsToInitOptions, type InitContext, type InitOptions} from '../types.js'

const mockDetectFramework = vi.hoisted(() => vi.fn())
const mockGetProjectDetails = vi.hoisted(() => vi.fn())
const mockGetProjectOutputPath = vi.hoisted(() => vi.fn())
const mockInitStudio = vi.hoisted(() => vi.fn())
const mockCreateFrontend = vi.hoisted(() => vi.fn())
const mockInstallFrontendDeps = vi.hoisted(() => vi.fn())
const mockLogin = vi.hoisted(() => vi.fn())
const mockMint = vi.hoisted(() => vi.fn())
const mockRecordUnclaimedProject = vi.hoisted(() => vi.fn())
const mockValidateSession = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core/ux', async () => import('@sanity/cli-test/mocks/cli-core/ux'))
vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: mockDetectFramework,
}))
vi.mock('../../../util/getProjectDefaults.js', () => ({
  getProjectDefaults: vi.fn().mockResolvedValue({}),
}))
vi.mock('../../../services/mintProject.js', () => ({mintUnclaimedProject: mockMint}))
vi.mock('../../../services/user.js', () => ({
  getCliUser: vi.fn().mockResolvedValue({id: 'user-123', name: 'Test User', provider: 'google'}),
}))
vi.mock('../../../util/unclaimedProjects.js', () => ({
  recordUnclaimedProject: mockRecordUnclaimedProject,
}))
vi.mock('../../auth/ensureAuthenticated.js', () => ({validateSession: mockValidateSession}))
vi.mock('../../auth/login/login.js', () => ({login: mockLogin}))
vi.mock('../../mcp/setupMCP.js', () => ({
  setupMCP: vi.fn().mockResolvedValue({
    alreadyConfiguredEditors: [],
    configuredEditors: [],
    detectedEditors: [],
    skillsToInstall: [],
    skipped: true,
  }),
}))
vi.mock('../../scaffold/createFrontend.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../scaffold/createFrontend.js')>()),
  createFrontend: mockCreateFrontend,
  installFrontendDeps: mockInstallFrontendDeps,
}))
vi.mock('../initStudio.js', () => ({initStudio: mockInitStudio}))
vi.mock('../project/getProjectDetails.js', () => ({getProjectDetails: mockGetProjectDetails}))
vi.mock('../project/getProjectOutputPath.js', () => ({
  getProjectOutputPath: mockGetProjectOutputPath,
}))

const mintedProject = {
  apiHost: 'https://api.sanity.io',
  claimApiUrl: 'https://api.sanity.io/claim',
  claimToken: 'claim-token',
  claimUrl: 'https://www.sanity.io/claim/abc',
  datasetName: 'production',
  expiresAt: '2026-12-13T12:00:00Z',
  resourceId: 'tmp123',
  termsNotice: 'By continuing you accept the Terms of Service.',
  termsUrl: 'https://www.sanity.io/legal/tos',
  token: 'temporary-token',
}

const baseOptions: InitOptions = {
  autoUpdates: true,
  bare: false,
  datasetDefault: false,
  fromCreate: false,
  install: true,
  mcpMode: 'skip',
  skillsMode: 'skip',
  unattended: false,
}

function createTestContext(): InitContext {
  return {
    output: {
      error: vi.fn() as unknown as InitContext['output']['error'],
      log: vi.fn(),
      logDiagnostic: vi.fn(),
      logJson: vi.fn(),
      warn: vi.fn(),
    },
    telemetry: {
      trace: vi.fn().mockReturnValue({
        complete: vi.fn(),
        error: vi.fn(),
        log: vi.fn(),
        newContext: vi.fn().mockReturnValue(vi.fn()),
        start: vi.fn(),
      }),
    } as unknown as InitContext['telemetry'],
    workDir: '/tmp/test-work-dir',
  }
}

function loggedLines(context: InitContext): string {
  return vi.mocked(context.output.log).mock.calls.flat().join('\n')
}

let outputPath: string

beforeEach(async () => {
  outputPath = await mkdtemp(path.join(tmpdir(), 'init-projectless-'))
  mockGetProjectOutputPath.mockImplementation(async (args) => args.outputPath ?? outputPath)
  mockInitStudio.mockImplementation(async (args) => {
    await mkdir(args.outputPath, {recursive: true})
    return 'pnpm'
  })
  mockMint.mockResolvedValue(mintedProject)
  mockRecordUnclaimedProject.mockReturnValue(true)
  mockValidateSession.mockResolvedValue(null)
})

afterEach(async () => {
  vi.clearAllMocks()
  await rm(outputPath, {force: true, recursive: true})
})

describe('initAction without an account', () => {
  test('--temporary-project scaffolds the Studio against a temporary project', async () => {
    const context = createTestContext()
    await initAction(
      {
        ...baseOptions,
        outputPath,
        projectName: 'Movie night',
        temporaryProject: true,
        unattended: true,
      },
      context,
    )

    expect(mockValidateSession).not.toHaveBeenCalled()
    expect(mockMint).toHaveBeenCalledWith({displayName: 'Movie night'})
    expect(mockRecordUnclaimedProject).toHaveBeenCalledWith(mintedProject)
    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({
        datasetName: 'production',
        displayName: 'Movie night',
        projectId: 'tmp123',
        projectToken: 'temporary-token',
      }),
    )
    const env = await readFile(path.join(outputPath, '.env.local'), 'utf8')
    expect(env).toContain('SANITY_AUTH_TOKEN="temporary-token"')
    expect(env).toContain('SANITY_PROJECT_ID="tmp123"')
    expect(loggedLines(context)).toContain(mintedProject.claimUrl)
    expect(loggedLines(context)).toContain(
      `#token=$token&claim=${encodeURIComponent(mintedProject.claimUrl)}`,
    )
    expect(loggedLines(context)).not.toContain(mintedProject.token)
  })

  test('provisions only with --bare and keeps the API token out of JSON', async () => {
    const context = createTestContext()
    await initAction(
      {...baseOptions, bare: true, json: true, temporaryProject: true, unattended: true},
      context,
    )
    expect(mockRecordUnclaimedProject).toHaveBeenCalledWith(mintedProject)
    expect(mockInitStudio).not.toHaveBeenCalled()
    expect(mockGetProjectOutputPath).not.toHaveBeenCalled()
    expect(context.output.logJson).toHaveBeenCalledWith(
      expect.objectContaining({
        claimUrl: mintedProject.claimUrl,
        dataset: 'production',
        projectId: 'tmp123',
      }),
    )
    expect(JSON.stringify(vi.mocked(context.output.logJson).mock.calls)).not.toContain(
      mintedProject.token,
    )
  })

  test('sets up the website with the Studio package manager and public project details', async () => {
    const context = createTestContext()
    context.workDir = outputPath
    mockCreateFrontend.mockImplementationOnce(async ({dirName, workDir}) =>
      mkdir(path.join(workDir, dirName)),
    )
    await initAction(
      {...baseOptions, temporaryProject: true, unattended: true, withNextjs: true},
      context,
    )
    expect(mockInitStudio.mock.calls[0][0].options.git).toBe(false)
    const studioEnv = await readFile(path.join(outputPath, 'sanity', '.env.local'), 'utf8')
    const webEnv = await readFile(path.join(outputPath, 'web', '.env.local'), 'utf8')
    expect(studioEnv).toContain(mintedProject.token)
    expect(webEnv).toContain('NEXT_PUBLIC_SANITY_PROJECT_ID="tmp123"')
    expect(webEnv).toContain('NEXT_PUBLIC_SANITY_DATASET="production"')
    expect(webEnv).not.toContain(mintedProject.token)
    expect(mockInstallFrontendDeps).toHaveBeenCalledWith(
      expect.objectContaining({packageManager: 'pnpm'}),
    )
    expect(loggedLines(context)).toContain('cd web && pnpm dev')
  })

  test.each([
    [undefined, false],
    [false, false],
    ['Add Studio', 'Add Studio'],
  ] as const)(
    'leaves a detected Next.js app alone and creates a standalone Studio (git: %s)',
    async (git, expectedGit) => {
      const context = createTestContext()
      context.workDir = outputPath
      mockDetectFramework.mockResolvedValueOnce({name: 'Next.js', slug: 'nextjs'})
      await writeFile(path.join(outputPath, 'web'), 'existing')
      await initAction(
        {...baseOptions, git, temporaryProject: true, unattended: true, withNextjs: true},
        context,
      )
      expect(mockInitStudio).toHaveBeenCalledOnce()
      expect(mockInitStudio.mock.calls[0][0].options.git).toBe(expectedGit)
      expect(mockCreateFrontend).not.toHaveBeenCalled()
      expect(await readFile(path.join(outputPath, 'web'), 'utf8')).toBe('existing')
    },
  )

  test('keeps Studio credentials when the website fails', async () => {
    const context = createTestContext()
    context.workDir = outputPath
    mockCreateFrontend.mockRejectedValueOnce(new FrontendScaffoldError('create-next-app failed'))
    await expect(
      initAction(
        {...baseOptions, temporaryProject: true, unattended: true, withNextjs: true},
        context,
      ),
    ).rejects.toThrow('create-next-app failed')
    expect(await readFile(path.join(outputPath, 'sanity', '.env.local'), 'utf8')).toContain(
      mintedProject.token,
    )
    expect(mockMint).toHaveBeenCalledOnce()
  })

  test.each(['sanity', 'web'])(
    'checks ./%s before creating a temporary project',
    async (target) => {
      const context = createTestContext()
      context.workDir = outputPath
      await writeFile(path.join(outputPath, target), 'existing')
      await expect(
        initAction(
          {...baseOptions, temporaryProject: true, unattended: true, withNextjs: true},
          context,
        ),
      ).rejects.toThrow(`./${target}`)
      expect(mockMint).not.toHaveBeenCalled()
    },
  )

  test('preserves an existing .env.local before minting a project', async () => {
    const file = path.join(outputPath, '.env.local')
    await writeFile(file, 'EXISTING=value')
    await expect(
      initAction(
        {
          ...baseOptions,
          outputPath,
          overwriteFiles: false,
          temporaryProject: true,
          unattended: true,
        },
        createTestContext(),
      ),
    ).rejects.toThrow(/already contains .env.local/)
    expect(mockMint).not.toHaveBeenCalled()
    expect(await readFile(file, 'utf8')).toBe('EXISTING=value')
  })

  test('does not replace an env file created during setup', async () => {
    const file = path.join(outputPath, '.env.local')
    mockInitStudio.mockImplementationOnce(() => writeFile(file, 'EXISTING=value'))
    await expect(
      initAction(
        {...baseOptions, outputPath, temporaryProject: true, unattended: true},
        createTestContext(),
      ),
    ).rejects.toThrow(/sanity projects unclaimed --project tmp123/)
    expect(await readFile(file, 'utf8')).toBe('EXISTING=value')
  })

  test('reports how to recover the token when Studio setup fails', async () => {
    const context = createTestContext()
    mockInitStudio.mockRejectedValueOnce(new Error('Install failed'))
    await expect(
      initAction({...baseOptions, outputPath, temporaryProject: true, unattended: true}, context),
    ).rejects.toThrow('Install failed')
    expect(context.output.warn).toHaveBeenCalledWith(
      expect.stringContaining('sanity projects unclaimed --project tmp123'),
    )
  })

  test('--skip-project scaffolds the Studio without a project or account', async () => {
    const context = createTestContext()
    await initAction({...baseOptions, outputPath, skipProject: true, unattended: true}, context)

    expect(mockValidateSession).not.toHaveBeenCalled()
    expect(mockMint).not.toHaveBeenCalled()
    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({datasetName: 'production', projectId: ''}),
    )
    expect(loggedLines(context)).toContain('not connected to a project yet')
  })

  test('fails before scaffolding when the temporary project credentials cannot be saved', async () => {
    mockRecordUnclaimedProject.mockReturnValue(false)

    await expect(
      initAction(
        {...baseOptions, outputPath, temporaryProject: true, unattended: true},
        createTestContext(),
      ),
    ).rejects.toThrow(/tmp123 was created, but its credentials could not be saved/)
    expect(mockInitStudio).not.toHaveBeenCalled()
  })

  test.each([
    ['an app template', {template: 'app-quickstart'}],
    ['a Blueprint', {withBlueprints: true}],
  ])('rejects --temporary-project for %s', async (_name, extra) => {
    const error = await initAction(
      {...baseOptions, outputPath, temporaryProject: true, ...extra},
      createTestContext(),
    ).catch((err: unknown) => err)

    expect(error).toBeInstanceOf(InitError)
    expect((error as InitError).message).toContain('--temporary-project only works')
    expect(mockMint).not.toHaveBeenCalled()
  })

  test('points unattended runs without a project at the account-free options', async () => {
    await expect(
      initAction({...baseOptions, outputPath, unattended: true}, createTestContext()),
    ).rejects.toThrow(/--temporary-project` or `--skip-project/)
  })

  test('asks how to set up when not logged in, and mints a temporary project when chosen', async () => {
    vi.mocked(select).mockResolvedValue('temporary')
    vi.mocked(input).mockResolvedValue('  ')

    await initAction({...baseOptions, outputPath}, createTestContext())

    expect(select).toHaveBeenCalledWith(
      expect.objectContaining({message: expect.stringContaining('not logged in')}),
    )
    expect(mockLogin).not.toHaveBeenCalled()
    expect(mockMint).toHaveBeenCalledWith({displayName: 'My Sanity project'})
  })

  test('requires login for an explicit project and dataset', async () => {
    const options = flagsToInitOptions(
      {
        'auto-updates': true,
        bare: false,
        dataset: 'staging',
        'dataset-default': false,
        'from-create': false,
        install: true,
        mcp: false,
        'no-git': false,
        project: 'example123',
        skills: false,
      },
      false,
      undefined,
      'skip',
      'skip',
    )
    mockGetProjectDetails.mockResolvedValue({
      datasetName: 'staging',
      displayName: 'Existing',
      isFirstProject: false,
      projectId: 'example123',
    })
    await initAction({...options, outputPath}, createTestContext())
    expect(select).not.toHaveBeenCalled()
    expect(mockLogin).toHaveBeenCalled()
    expect(mockInitStudio).toHaveBeenCalledWith(
      expect.objectContaining({datasetName: 'staging', projectId: 'example123'}),
    )
  })

  test.each([{projectName: 'Movie night'}, {importDataset: true}])(
    'offers temporary but not skip for %o',
    async (extra) => {
      vi.mocked(select).mockResolvedValue('temporary')
      vi.mocked(input).mockResolvedValue('Movie night')
      await initAction({...baseOptions, ...extra, outputPath}, createTestContext())
      expect(select).toHaveBeenCalledWith(
        expect.objectContaining({
          choices: [
            expect.objectContaining({value: 'account'}),
            expect.objectContaining({value: 'temporary'}),
          ],
        }),
      )
    },
  )

  test('logs in when the account option is chosen', async () => {
    vi.mocked(select).mockResolvedValue('account')
    mockGetProjectDetails.mockResolvedValue({
      datasetName: 'production',
      displayName: 'Existing',
      isFirstProject: false,
      projectId: 'existing',
    })

    await initAction({...baseOptions, outputPath}, createTestContext())

    expect(mockLogin).toHaveBeenCalled()
    expect(mockMint).not.toHaveBeenCalled()
    expect(mockInitStudio).toHaveBeenCalledWith(expect.objectContaining({projectId: 'existing'}))
  })

  test('does not offer account-free setup to logged-in users', async () => {
    mockValidateSession.mockResolvedValue({id: 'user-123', name: 'Test User', provider: 'google'})
    mockGetProjectDetails.mockResolvedValue({
      datasetName: 'production',
      displayName: 'Existing',
      isFirstProject: false,
      projectId: 'existing',
    })

    await initAction({...baseOptions, outputPath}, createTestContext())

    expect(select).not.toHaveBeenCalled()
    expect(mockMint).not.toHaveBeenCalled()
  })
})
