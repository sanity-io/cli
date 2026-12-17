import {getStudioConfig} from '@sanity/cli-core'
import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {testCommand} from '@sanity/cli-test'
import open from 'open'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {ManageCommand} from '../manage.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))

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

  test.each([{link: undefined}, {link: {incompleteLink: true}}])(
    'asks for a complete Stack link before opening Dashboard with $link',
    async ({link}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValueOnce(link)

      const {error} = await testCommand(ManageCommand, ['--blueprints'], {
        mocks: {...defaultMocks, cliConfig: {api: {projectId: 'studio-project'}}},
      })

      expect(error?.message).toContain('sanity blueprints config --edit')
      expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
      expect(open).not.toHaveBeenCalled()
    },
  )

  test('reports an unreadable Stack link without opening Dashboard', async () => {
    hasBlueprintConfig.mockReturnValue(true)
    getCheckoutBlueprint.mockImplementationOnce(() => {
      throw new Error('Invalid link')
    })

    const {error} = await testCommand(ManageCommand, ['--blueprints'], {mocks: defaultMocks})

    expect(error?.message).toContain('.sanity/blueprint.config.json')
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

  test('open root link to manage page if studio config is array', async () => {
    vi.mocked(getStudioConfig).mockResolvedValueOnce([
      {
        basePath: 'test-base-path',
        dataset: 'test-dataset',
        name: 'test-name',
        projectId: 'test-project-id',
        schema: {
          _original: {
            types: [],
          },
          types: [],
        },
        title: 'test-title',
        unstable_sources: [],
      },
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
