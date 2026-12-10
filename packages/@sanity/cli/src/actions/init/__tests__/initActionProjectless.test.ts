/**
 * Setting up a Studio without an account: a temporary (unclaimed) project, or no project at all.
 * Collaborators around the setup choice are mocked; `initAction`'s own control flow is real.
 */
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import path from 'node:path'

import {input, select} from '@sanity/cli-core/ux'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {initAction} from '../initAction.js'
import {InitError} from '../initError.js'
import {type InitContext, type InitOptions} from '../types.js'

const mockGetProjectDetails = vi.hoisted(() => vi.fn())
const mockGetProjectOutputPath = vi.hoisted(() => vi.fn())
const mockInitStudio = vi.hoisted(() => vi.fn())
const mockLogin = vi.hoisted(() => vi.fn())
const mockMint = vi.hoisted(() => vi.fn())
const mockRecordUnclaimedProject = vi.hoisted(() => vi.fn())
const mockValidateSession = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core/ux', async () => import('@sanity/cli-test/mocks/cli-core/ux'))
vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: vi.fn().mockResolvedValue(null),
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
  mockGetProjectOutputPath.mockResolvedValue(outputPath)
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
    ['--bare', {bare: true}],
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
