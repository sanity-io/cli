import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {confirm, select} from '@sanity/cli-core/ux'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {MEDIA_LIBRARY_API_VERSION} from '../../../services/mediaLibraries.js'
import {MediaDeleteAspectCommand} from '../delete-aspect.js'

const {getCheckoutBlueprint, hasBlueprintConfig} = vi.hoisted(() => ({
  getCheckoutBlueprint: vi.fn(),
  hasBlueprintConfig: vi.fn(),
}))
vi.mock('../../../util/checkoutBlueprint.js', () => ({getCheckoutBlueprint, hasBlueprintConfig}))
vi.mock('../../../services/blueprints.js', () => ({
  getDeployedStack: async () => ({
    resources: [{externalId: 'linked-project:production', type: 'sanity.project.dataset'}],
  }),
}))

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    confirm: vi.fn(),
    select: vi.fn(),
  }
})

const mockConfirm = vi.mocked(confirm)
const mockSelect = vi.mocked(select)

const defaultMocks = {
  cliConfig: {
    api: {
      projectId: 'test-project-id',
    },
  },
  isInteractive: true,
  projectRoot: {
    directory: '/test/project',
    path: '/test/project/sanity.config.ts',
    root: '/test/project',
    type: 'studio' as const,
  },
  token: 'test-token',
}

describe('#media:delete-aspect', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('should error if aspect name is not provided', async () => {
    const {error} = await testCommand(MediaDeleteAspectCommand, [], {mocks: defaultMocks})

    expect(error?.message).toMatchInlineSnapshot(`
      "Missing 1 required arg:
      aspectName  Name of the aspect to delete
      See more help with --help"
    `)
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('should error if project ID is not configured', async () => {
    const {error} = await testCommand(MediaDeleteAspectCommand, ['myAspect'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {},
      },
    })

    expect(error?.message).toContain('Unable to determine project ID')
    expect(error?.oclif?.exit).toBe(1)
  })

  test.each([
    {flags: [], projectId: 'test-project-id'},
    {flags: ['--no-blueprints'], projectId: 'test-project-id'},
    {flags: ['--blueprints'], projectId: 'linked-project'},
    {flags: ['--blueprints', '--project', 'explicit-project'], projectId: 'explicit-project'},
  ])(
    'deletes an aspect with confirmation in $projectId with $flags',
    async ({flags, projectId}) => {
      hasBlueprintConfig.mockReturnValue(true)
      getCheckoutBlueprint.mockReturnValue({
        directory: '/test/project',
        scopeId: 'linked-project',
        scopeType: 'project',
        stackId: 'ST-checkout',
      })

      // Mock the media libraries API call
      mockApi({
        apiVersion: MEDIA_LIBRARY_API_VERSION,
        method: 'get',
        query: {projectId},
        uri: '/media-libraries',
      }).reply(200, {
        data: [
          {
            id: 'test-library-id',
            organizationId: 'test-org-id',
            status: 'active',
          },
        ],
      })

      mockSelect.mockResolvedValue('test-library-id')
      mockConfirm.mockResolvedValue(true)

      mockApi({
        apiVersion: MEDIA_LIBRARY_API_VERSION,
        method: 'post',
        uri: '/media-libraries/test-library-id/mutate',
      }).reply(200, {results: [{id: 'myAspect'}]})

      const {error, stdout} = await testCommand(MediaDeleteAspectCommand, ['myAspect', ...flags], {
        mocks: defaultMocks,
      })

      expect(error).toBeUndefined()
      expect(mockConfirm).toHaveBeenCalledWith({
        default: false,
        message: expect.stringContaining('Are you absolutely sure'),
      })
      expect(stdout).toContain('✓')
      expect(stdout).toContain('Deleted aspect')
      expect(stdout).toContain('myAspect')
    },
  )

  test('should skip confirmation with --yes flag', async () => {
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      uri: '/media-libraries/test-library-id/mutate',
    }).reply(200, {results: [{id: 'myAspect'}]})

    await testCommand(
      MediaDeleteAspectCommand,
      ['myAspect', '--media-library-id', 'test-library-id', '--yes'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )

    expect(mockConfirm).not.toHaveBeenCalled()
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test.each(['--yes', '-y'])('should require the media library ID with %s', async (yesFlag) => {
    const {error} = await testCommand(MediaDeleteAspectCommand, ['myAspect', yesFlag], {
      mocks: defaultMocks,
    })

    expect(error?.message).toContain('Missing required flag media-library-id')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockSelect).not.toHaveBeenCalled()
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('should cancel operation if user declines confirmation', async () => {
    // Mock the media libraries API call
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'get',
      query: {projectId: 'test-project-id'},
      uri: '/media-libraries',
    }).reply(200, {
      data: [
        {
          id: 'test-library-id',
          organizationId: 'test-org-id',
          status: 'active',
        },
      ],
    })

    mockSelect.mockResolvedValue('test-library-id')
    mockConfirm.mockResolvedValue(false)

    const {error, stdout} = await testCommand(MediaDeleteAspectCommand, ['myAspect'], {
      mocks: defaultMocks,
    })

    expect(mockConfirm).toHaveBeenCalled()
    expect(stdout).toContain('Operation cancelled')
    expect(error?.oclif?.exit).toBe(exitCodes.USER_ABORT)
  })

  test('requires the media library ID and confirmation in unattended mode', async () => {
    const missingLibrary = await testCommand(MediaDeleteAspectCommand, ['myAspect'], {
      mocks: {
        ...defaultMocks,
        cliConfig: {},
        isInteractive: false,
      },
    })
    expect(missingLibrary.error?.message).toContain('Missing required flag')
    expect(missingLibrary.error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)

    const missingConfirmation = await testCommand(
      MediaDeleteAspectCommand,
      ['myAspect', '--media-library-id', 'test-library-id'],
      {mocks: {...defaultMocks, isInteractive: false}},
    )
    expect(missingConfirmation.error?.message).toContain('Missing required flag yes')
    expect(missingConfirmation.error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockSelect).not.toHaveBeenCalled()
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('should use --media-library-id flag when provided', async () => {
    mockConfirm.mockResolvedValue(true)

    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      uri: '/media-libraries/custom-library-id/mutate',
    }).reply(200, {results: [{id: 'myAspect'}]})

    await testCommand(
      MediaDeleteAspectCommand,
      ['myAspect', '--media-library-id', 'custom-library-id', '--yes'],
      {mocks: defaultMocks},
    )

    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('should warn if aspect does not exist', async () => {
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      uri: '/media-libraries/test-library-id/mutate',
    }).reply(200, {results: []})

    const {stderr, stdout} = await testCommand(
      MediaDeleteAspectCommand,
      ['nonExistentAspect', '--media-library-id', 'test-library-id', '--yes'],
      {mocks: defaultMocks},
    )

    expect(stderr).toContain("There's no deployed aspect with that name")
    expect(stdout).toContain('nonExistentAspect')
  })

  test('should handle API errors gracefully', async () => {
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      uri: '/media-libraries/test-library-id/mutate',
    }).reply(500, {message: 'Network timeout'})

    const {error} = await testCommand(
      MediaDeleteAspectCommand,
      ['myAspect', '--media-library-id', 'test-library-id', '--yes'],
      {mocks: defaultMocks},
    )

    expect(error?.message).toContain('Failed to delete aspect')
    expect(error?.oclif?.exit).toBe(1)
  })

  test('should fetch and present media libraries for selection', async () => {
    // Mock the media libraries API call
    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'get',
      query: {projectId: 'test-project-id'},
      uri: '/media-libraries',
    }).reply(200, {
      data: [
        {
          id: 'selected-library-id',
          organizationId: 'test-org-id',
          status: 'active',
        },
      ],
    })

    mockSelect.mockResolvedValue('selected-library-id')
    mockConfirm.mockResolvedValue(true)

    mockApi({
      apiVersion: MEDIA_LIBRARY_API_VERSION,
      method: 'post',
      uri: '/media-libraries/selected-library-id/mutate',
    }).reply(200, {results: [{id: 'myAspect'}]})

    await testCommand(MediaDeleteAspectCommand, ['myAspect'], {mocks: defaultMocks})

    expect(mockSelect).toHaveBeenCalledWith(
      expect.objectContaining({
        message: 'Select media library',
      }),
    )
  })
})
