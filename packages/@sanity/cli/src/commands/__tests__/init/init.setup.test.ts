import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {createTestClient, mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {selectTemplate} from '../../../actions/init/scaffoldTemplate.js'
import {PROJECT_FEATURES_API_VERSION} from '../../../services/getProjectFeatures.js'
import {InitCommand} from '../../init.js'

const mocks = vi.hoisted(() => ({
  checkIsRemoteTemplate: vi.fn().mockReturnValue(false),
  detectFrameworkRecord: vi.fn(),
  fetchNewInstructions: vi.fn(),
  getById: vi.fn(),
  getGitHubRepoInfo: vi.fn(),
  listDatasets: vi.fn(),
  listProjects: vi.fn(),
  promptForTypeScript: vi.fn(),
}))

vi.mock('../../../services/newInstructions.js', () => ({
  fetchNewInstructions: mocks.fetchNewInstructions,
}))
vi.mock('../../../util/detectFramework.js', () => ({
  detectFrameworkRecord: mocks.detectFrameworkRecord,
}))

vi.mock('../../../actions/init/remoteTemplate.js', () => ({
  checkIsRemoteTemplate: mocks.checkIsRemoteTemplate,
  getGitHubRepoInfo: mocks.getGitHubRepoInfo,
}))

vi.mock('../../../prompts/init/promptForTypescript.js', () => ({
  promptForTypeScript: mocks.promptForTypeScript,
}))

vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {
    ...actual,
    getGlobalCliClient: vi.fn().mockResolvedValue({
      projects: {
        list: mocks.listProjects,
      },
      users: {
        getById: mocks.getById,
      } as never,
    }),
    getProjectCliClient: vi.fn().mockImplementation(async (options) => {
      const client = createTestClient({
        apiVersion: options.apiVersion,
        token: 'test-token',
      })

      return {
        datasets: {
          list: mocks.listDatasets,
        } as never,
        request: client.request,
      }
    }),
  }
})

// Set default mock behavior for getById
mocks.getById.mockResolvedValue({
  email: 'test@example.com',
  id: 'user-123',
  name: 'Test User',
  provider: 'saml-123',
})

const defaultMocks = {
  projectRoot: {
    directory: '/test/work/dir',
    path: '/test/work/dir',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const setupBareProjectMocks = () => {
  mocks.listProjects.mockResolvedValueOnce([
    {createdAt: '2024-01-01T00:00:00Z', displayName: 'Test Project', id: 'test-project'},
  ])
  mocks.listDatasets.mockResolvedValueOnce([{aclMode: 'public', name: 'production'}])
  mockApi({
    apiVersion: PROJECT_FEATURES_API_VERSION,
    uri: '/features',
  }).reply(200, [])
}

describe('#init: oclif command setup', () => {
  test('--instructions prints the agent guide before setup', async () => {
    mocks.fetchNewInstructions.mockResolvedValueOnce('# Agent guide')
    const {stdout} = await testCommand(InitCommand, ['--instructions'], {mocks: defaultMocks})
    expect(stdout).toContain('# Nothing has been created yet')
    expect(stdout).toContain('npm create sanity@latest -- --temporary-project --with-nextjs')
    expect(stdout).toContain('# Agent guide')
    expect(mocks.detectFrameworkRecord).not.toHaveBeenCalled()
  })

  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test.each([
    {flag1: 'auto-updates', flag2: 'bare'},
    {flag1: 'coupon=123', flag2: 'project-plan=123'},
    {flag1: 'dataset="123', flag2: 'dataset-default'},
    {flag1: 'dashboard', flag2: 'bare'},
    {flag1: 'dashboard', flag2: 'env=.env'},
    {flag1: 'env=.env', flag2: 'bare'},
    {flag1: 'git=test', flag2: 'bare'},
    {flag1: 'no-git', flag2: 'git=test'},
    {flag1: 'output-path=/test-path', flag2: 'bare'},
    {flag1: 'package-manager=pnpm', flag2: 'bare'},
    {flag1: 'template=test', flag2: 'bare'},
    {flag1: 'typescript', flag2: 'bare'},
    {flag1: 'project=test', flag2: 'create-project=test'},
    {flag1: 'project=test', flag2: 'project-name=test'},
    {flag1: 'project-name=test', flag2: 'create-project=test'},
  ])('throws error when `$flag1` and `$flag2` flags are both passed', async ({flag1, flag2}) => {
    const {error} = await testCommand(InitCommand, [`--${flag1}`, `--${flag2}`], {
      mocks: {
        isInteractive: true,
        token: 'test-token',
      },
    })

    const [name1] = flag1.split('=')
    const [name2, value2 = 'true'] = flag2.split('=')

    expect(error?.message).toContain(
      `--${name2}=${value2} cannot also be provided when using --${name1}`,
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test.each([
    {
      flag: 'env',
      message: 'Env filename (`--env`) must start with `.env`',
      value: 'invalid.txt',
    },
    {
      flag: 'visibility',
      message: 'Expected --visibility=opaque to be one of: public, private',
      value: 'opaque',
    },
    {
      flag: 'package-manager',
      message: 'Expected --package-manager=pnm to be one of: npm, yarn, pnpm',
      value: 'pnm',
    },
  ])('throws error when `$flag` value is invalid', async ({flag, message, value}) => {
    const {error} = await testCommand(InitCommand, [`--${flag}=${value}`], {
      mocks: {
        isInteractive: true,
        token: 'test-token',
      },
    })

    expect(error?.message).toContain(message)
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('throws error when type argument is passed', async () => {
    const {error} = await testCommand(InitCommand, ['bad-argument'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error?.message).toContain('Unknown init type "bad-argument"')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws deprecation error when type argument is passed with `plugin`', async () => {
    const {error} = await testCommand(InitCommand, ['plugin'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error?.message).toContain('Initializing plugins through the CLI is no longer supported')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error when `reconfigure` flag is passed', async () => {
    const {error} = await testCommand(InitCommand, ['--reconfigure'], {
      mocks: {
        ...defaultMocks,
        isInteractive: true,
      },
    })

    expect(error?.message).toContain(
      '--reconfigure is deprecated - manual configuration is now required',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('throws error when framework and remote template are used together', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce({
      name: 'Next.js',
      slug: 'nextjs',
    })
    mocks.checkIsRemoteTemplate.mockReturnValueOnce(true)
    mocks.getGitHubRepoInfo.mockResolvedValueOnce({
      branch: 'main',
      owner: 'sanity-io',
      repo: 'sanity',
    })

    const {error} = await testCommand(
      InitCommand,
      ['--template=https://github.com/sanity-io/sanity'],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    expect(error?.message).toContain(
      'A remote template cannot be used with a detected framework. Detected: Next.js',
    )
    expect(error?.oclif?.exit).toBe(1)
  })

  test('defaults to the production dataset in unattended mode without --dataset', async () => {
    // Mock no framework or a non-Next.js framework
    mocks.detectFrameworkRecord.mockResolvedValueOnce(null)
    setupBareProjectMocks()

    // Use --bare to bypass the --output-path requirement, omit --dataset
    const {error, stdout} = await testCommand(
      InitCommand,
      ['--yes', '--bare', '--project=test-project'],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    if (error) throw error
    expect(stdout).toContain('Dataset: production')
  })

  test('throws error when `output-path` is not used in unattended mode with non-nextjs project', async () => {
    // Mock no framework or a non-Next.js framework
    mocks.detectFrameworkRecord.mockResolvedValueOnce(null)

    const {error} = await testCommand(InitCommand, ['--yes', '--project=test-project'], {
      mocks: {
        ...defaultMocks,
      },
    })

    // Should throw output-path error for non-Next.js projects
    expect(error?.message).toBe(
      'Output path is required in unattended mode. Pass it with `--output-path <path>`.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('does not require `output-path` in unattended mode when `bare` is used', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce(null)
    setupBareProjectMocks()

    const {error, stdout} = await testCommand(
      InitCommand,
      ['--yes', '--bare', '--dataset=production', '--project=test-project'],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    if (error) throw error
    expect(stdout).toContain('Project ID: test-project')
  })

  test('throws error when in unattended mode and `project` and `project-name` not set', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce({
      name: 'Next.js',
      slug: 'nextjs',
    })

    const {error} = await testCommand(
      InitCommand,
      [
        '--yes',
        '--dataset=production',
        // Deliberately omitting --project and --project-name
      ],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    expect(error?.message).toBe(
      'Project is required in unattended mode. Pass `--project <id>`, or `--project-name <name>` ' +
        'with `--organization <id>` to create one.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('throws error when in unattended mode and `project-name` set without `organization`', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce({
      name: 'Next.js',
      slug: 'nextjs',
    })

    const {error} = await testCommand(
      InitCommand,
      ['--yes', '--dataset=production', '--project-name=test'],
      {
        mocks: {
          ...defaultMocks,
        },
      },
    )

    expect(error?.message).toBe(
      'Organization is required when creating a project in unattended mode. ' +
        'Pass it with `--organization <id>`.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('reports all missing unattended options before authentication', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce(null)

    const {error} = await testCommand(InitCommand, ['--yes'], {
      mocks: {
        ...defaultMocks,
      },
    })

    expect(error?.message).toBe(
      'Output path is required in unattended mode. Pass it with `--output-path <path>`.\n' +
        'Error: Project is required in unattended mode. ' +
        'Pass `--project <id>`, or `--project-name <name>` with `--organization <id>` to create one. ' +
        'To set up without an account, pass `--temporary-project` or `--skip-project` instead.',
    )
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mocks.getById).not.toHaveBeenCalled()
  })

  test('logs properly if app template flag is not valid', async () => {
    mocks.detectFrameworkRecord.mockResolvedValueOnce(null)

    const {stdout} = await testCommand(
      InitCommand,
      [
        '--template=invalid-template-name', // Not a valid app template
      ],
      {
        mocks: {
          ...defaultMocks,
          isInteractive: true,
        },
      },
    )

    // When template is not an app template, it should log "Fetching existing projects"
    expect(stdout).toContain('Fetching existing projects')
  })
})

const traceMock = {
  log: vi.fn(),
}

const baseOptions = {
  autoUpdates: true,
  bare: false,
  datasetDefault: false,
  fromCreate: false,
  install: true,
  mcpMode: 'skip' as const,
  skillsMode: 'skip' as const,
  template: 'clean',
  unattended: true,
}

describe('#init: selectTemplate', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  test('defaults to TypeScript when unattended and typescript flag is undefined', async () => {
    const result = await selectTemplate({
      options: {...baseOptions, typescript: undefined},
      remoteTemplateInfo: undefined,
      trace: traceMock as never,
    })

    expect(result.useTypeScript).toBe(true)
    expect(mocks.promptForTypeScript).not.toHaveBeenCalled()
  })

  test('respects explicit --no-typescript in unattended mode', async () => {
    const result = await selectTemplate({
      options: {...baseOptions, typescript: false},
      remoteTemplateInfo: undefined,
      trace: traceMock as never,
    })

    expect(result.useTypeScript).toBe(false)
    expect(mocks.promptForTypeScript).not.toHaveBeenCalled()
  })

  test('respects explicit --typescript in unattended mode', async () => {
    const result = await selectTemplate({
      options: {...baseOptions, typescript: true},
      remoteTemplateInfo: undefined,
      trace: traceMock as never,
    })

    expect(result.useTypeScript).toBe(true)
    expect(mocks.promptForTypeScript).not.toHaveBeenCalled()
  })

  test('prompts for TypeScript when interactive and flag is undefined', async () => {
    mocks.promptForTypeScript.mockResolvedValueOnce(false)

    const result = await selectTemplate({
      options: {...baseOptions, typescript: undefined, unattended: false},
      remoteTemplateInfo: undefined,
      trace: traceMock as never,
    })

    expect(result.useTypeScript).toBe(false)
    expect(mocks.promptForTypeScript).toHaveBeenCalledOnce()
  })

  test('does not prompt when interactive and --typescript is explicitly set', async () => {
    const result = await selectTemplate({
      options: {...baseOptions, typescript: true, unattended: false},
      remoteTemplateInfo: undefined,
      trace: traceMock as never,
    })

    expect(result.useTypeScript).toBe(true)
    expect(mocks.promptForTypeScript).not.toHaveBeenCalled()
  })
})
