import {beforeEach, describe, expect, test, vi} from 'vitest'

import {initStudio} from '../initStudio.js'

const mockUpdateProjectInitializedAt = vi.hoisted(() => vi.fn())
const mockScaffoldAndInstall = vi.hoisted(() => vi.fn())
const mockSelectTemplate = vi.hoisted(() => vi.fn())
const mockGetCliToken = vi.hoisted(() => vi.fn())
const mockImportRun = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getCliToken: mockGetCliToken,
}))
vi.mock('../../../commands/datasets/import.js', () => ({
  ImportDatasetCommand: {run: mockImportRun},
}))

vi.mock('../../../services/projects.js', () => ({
  updateProjectInitializedAt: mockUpdateProjectInitializedAt,
}))
vi.mock('../scaffoldTemplate.js', () => ({
  scaffoldAndInstall: mockScaffoldAndInstall,
  selectTemplate: mockSelectTemplate,
}))

const mockOutputLog = vi.fn()
const output = {log: mockOutputLog} as never
const trace = {error: vi.fn(), log: vi.fn()} as never
const args = {
  datasetName: 'production',
  defaults: {projectName: 'My Project'},
  displayName: 'My Project',
  isFirstProject: false,
  mcpConfigured: [],
  options: {install: true, unattended: true},
  organizationId: undefined,
  output,
  outputPath: '/tmp/my-project/sanity',
  projectId: 'abc123',
  remoteTemplateInfo: undefined,
  sluggedName: 'sanity-studio',
  trace,
  workbench: false,
  workDir: '/tmp/my-project',
} as const

beforeEach(() => {
  vi.clearAllMocks()
  mockUpdateProjectInitializedAt.mockResolvedValue(undefined)
  mockSelectTemplate.mockResolvedValue({
    template: {},
    templateName: 'clean',
    useTypeScript: true,
  })
  mockScaffoldAndInstall.mockResolvedValue({pkgManager: 'npm'})
  mockGetCliToken.mockResolvedValue('user-token')
})

describe('initStudio', () => {
  test('lets the parent mint flow own the generated-project outro', async () => {
    await initStudio({...args, preclaim: true} as never)

    expect(mockScaffoldAndInstall).toHaveBeenCalled()
    expect(mockUpdateProjectInitializedAt).not.toHaveBeenCalled()
    expect(mockOutputLog).not.toHaveBeenCalled()
  })

  test('keeps the standalone Studio outro for regular init calls', async () => {
    await initStudio({...args, preclaim: false} as never)

    expect(mockUpdateProjectInitializedAt).toHaveBeenCalledWith(args.projectId)
    const lines = mockOutputLog.mock.calls.flat().join('\n')
    expect(lines).toContain('Success! Your Studio has been created')
    expect(lines).toContain('Get started by running npm run dev')
  })

  test('tells the user to install first when the install was skipped', async () => {
    await initStudio({
      ...args,
      options: {...args.options, install: false},
      preclaim: false,
    } as never)

    const lines = mockOutputLog.mock.calls.flat().join('\n')
    expect(lines).toContain('Get started by running npm install, then npm run dev')
  })

  test('imports sample data with a temporary project token, not the user token', async () => {
    mockSelectTemplate.mockResolvedValue({
      template: {datasetUrl: 'https://example.com/data.tar.gz'},
      templateName: 'moviedb',
      useTypeScript: true,
    })

    await initStudio({
      ...args,
      options: {...args.options, importDataset: true},
      projectToken: 'temporary-token',
    } as never)

    expect(mockImportRun).toHaveBeenCalledWith(
      expect.arrayContaining(['--token', 'temporary-token']),
      expect.anything(),
    )
    // The user's account can't access a temporary project.
    expect(mockUpdateProjectInitializedAt).not.toHaveBeenCalled()
  })

  test('skips sample data and project metadata without a project', async () => {
    mockSelectTemplate.mockResolvedValue({
      template: {datasetUrl: 'https://example.com/data.tar.gz'},
      templateName: 'moviedb',
      useTypeScript: true,
    })

    await initStudio({
      ...args,
      options: {...args.options, importDataset: true},
      projectId: '',
    } as never)

    expect(mockScaffoldAndInstall).toHaveBeenCalled()
    expect(mockImportRun).not.toHaveBeenCalled()
    expect(mockUpdateProjectInitializedAt).not.toHaveBeenCalled()
  })
})
