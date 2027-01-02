import {getStudioConfig} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import open from 'open'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {StackLinkReadError} from '../../util/stackLinkError.js'
import {ManageCommand} from '../manage.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../util/checkoutBlueprint.js', () => ({
  getCheckoutBlueprint,
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject: vi.fn().mockReturnValue(false),
}))

vi.mock('@sanity/cli-core', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core')>('@sanity/cli-core')
  return {
    ...actual,
    getStudioConfig: vi.fn(),
  }
})

const defaultMocks = {
  cliConfig: {},
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
}

const studioWorkspace = {
  basePath: '/workspace',
  dataset: 'test-dataset',
  name: 'test-name',
  projectId: 'test-project-id',
  schema: {_original: {types: []}, types: []},
  title: 'test-title',
  unstable_sources: [],
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('#manage', () => {
  test.each([
    {scopeType: 'project', url: 'https://www.sanity.io/manage/project/linked-scope'},
    {scopeType: 'organization', url: 'https://www.sanity.io/organizations/linked-scope'},
  ])('opens Dashboard for the linked $scopeType Stack', async ({scopeType, url}) => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-scope',
      scopeType,
      stackId: 'ST-checkout',
    })
    const {error, stdout} = await testCommand(ManageCommand, ['--blueprints'], {
      mocks: {...defaultMocks, cliConfig: {api: {projectId: 'studio-project'}}},
    })

    expect(error).toBeUndefined()
    expect(stdout).toContain(`Opening ${url}`)
    expect(open).toHaveBeenCalledWith(url)
    expect(getStudioConfig).not.toHaveBeenCalled()
  })

  test.each([
    {args: ['--blueprints'], link: undefined},
    {
      args: ['--blueprints', '--print-url'],
      link: {directory: process.cwd(), incompleteLink: true, missing: ['stackId']},
    },
  ])('asks for a complete Stack link with $link', async ({args, link}) => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce(link)

    const {error} = await testCommand(ManageCommand, args, {
      mocks: {...defaultMocks, cliConfig: {api: {projectId: 'studio-project'}}},
    })

    expect(error?.message).toContain('sanity blueprints config --edit')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(open).not.toHaveBeenCalled()
  })

  test('reports an unreadable Stack link without opening Dashboard', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new StackLinkReadError(
        {directory: process.cwd(), error: new SyntaxError('Invalid link')},
        process.cwd(),
      )
    })

    const {error} = await testCommand(ManageCommand, ['--blueprints'], {mocks: defaultMocks})

    expect(error?.message).toContain('contains invalid JSON')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(open).not.toHaveBeenCalled()
  })

  test('uses the Studio project with --no-blueprints', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    const {error} = await testCommand(ManageCommand, ['--no-blueprints'], {
      mocks: {...defaultMocks, cliConfig: {api: {projectId: 'studio-project'}}},
    })

    expect(error).toBeUndefined()
    expect(open).toHaveBeenCalledWith('https://www.sanity.io/manage/project/studio-project')
    expect(getCheckoutBlueprint).not.toHaveBeenCalled()
  })

  test('prints the project URL without using the browser', async () => {
    const {error, stdout} = await testCommand(ManageCommand, ['--print-url'], {
      mocks: {...defaultMocks, cliConfig: {api: {projectId: 'studio-project'}}},
    })

    expect(error).toBeUndefined()
    expect(stdout.trim()).toBe('https://www.sanity.io/manage/project/studio-project')
    expect(open).not.toHaveBeenCalled()
  })

  test('prints the URL for the linked organization Stack', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockReturnValueOnce({
      directory: '/test/path',
      scopeId: 'linked-organization',
      scopeType: 'organization',
      stackId: 'ST-checkout',
    })
    const {error, stdout} = await testCommand(ManageCommand, ['--blueprints', '--print-url'], {
      mocks: defaultMocks,
    })

    expect(error).toBeUndefined()
    expect(stdout.trim()).toBe('https://www.sanity.io/organizations/linked-organization')
    expect(open).not.toHaveBeenCalled()
  })

  test('requires a configured project to print a Classic Dashboard URL', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce({...studioWorkspace, projectId: ''})

    const {error, stdout} = await testCommand(ManageCommand, ['--print-url'], {mocks: defaultMocks})

    expect(error?.message).toContain('`api.projectId`')
    expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
    expect(stdout).not.toContain('https://www.sanity.io/manage/')
    expect(open).not.toHaveBeenCalled()
  })

  test('prints and opens the same Dashboard URL when Studio workspaces share a project', async () => {
    const workspaces = [
      studioWorkspace,
      {...studioWorkspace, basePath: '/editorial', name: 'editorial'},
    ]
    vi.mocked(getStudioConfig).mockResolvedValueOnce(workspaces)

    const {error, stdout} = await testCommand(ManageCommand, ['--print-url'], {mocks: defaultMocks})

    expect(error).toBeUndefined()
    expect(stdout.trim()).toBe('https://www.sanity.io/manage/project/test-project-id')
    expect(open).not.toHaveBeenCalled()

    vi.mocked(getStudioConfig).mockResolvedValueOnce(workspaces)

    const opened = await testCommand(ManageCommand, [], {mocks: defaultMocks})
    expect(opened.error).toBeUndefined()
    expect(open).toHaveBeenCalledWith(stdout.trim())
  })

  test('asks for a CLI project when the Studio workspaces use different projects', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce([
      studioWorkspace,
      {...studioWorkspace, basePath: '/editorial', name: 'editorial', projectId: 'editorial'},
    ])

    const {error} = await testCommand(ManageCommand, ['--print-url'], {mocks: defaultMocks})

    expect(error?.message).toContain('Set `api.projectId` in the CLI config to choose a project')
    expect(error?.oclif?.exit).toBe(exitCodes.RUNTIME_ERROR)
    expect(open).not.toHaveBeenCalled()
  })

  test('open link to project management interface if cli config has projectId', async () => {
    const {stdout} = await testCommand(ManageCommand, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {
          api: {
            projectId: 'test-project-id',
          },
        },
      },
    })

    expect(stdout).toContain('Opening https://www.sanity.io/manage/project/test-project-id')
    // Mocked in test setup
    expect(open).toHaveBeenCalledWith('https://www.sanity.io/manage/project/test-project-id')
  })

  test('open link to project management interface if studio config has projectId', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce({
      basePath: 'test-base-path',
      dataset: 'test-dataset',
      name: 'test-name',
      projectId: 'test-project-id',
      schema: {
        types: [],
      },
      unstable_sources: [],
    })

    const {stdout} = await testCommand(ManageCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Opening https://www.sanity.io/manage/project/test-project-id')
    // Mocked in test setup
    expect(open).toHaveBeenCalledWith('https://www.sanity.io/manage/project/test-project-id')
  })

  test('opens the Dashboard root when different projects are configured', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce([
      studioWorkspace,
      {...studioWorkspace, basePath: '/editorial', name: 'editorial', projectId: 'editorial'},
    ])

    const {stdout} = await testCommand(ManageCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Opening https://www.sanity.io/manage/')
    // Mocked in test setup
    expect(open).toHaveBeenCalledWith('https://www.sanity.io/manage/')
  })

  test('opens root manage page if no projectId is found', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce({} as never)

    const {stdout} = await testCommand(ManageCommand, [], {mocks: defaultMocks})

    expect(stdout).toContain('Opening https://www.sanity.io/manage/')
    // Mocked in test setup
    expect(open).toHaveBeenCalledWith('https://www.sanity.io/manage/')
  })
})
