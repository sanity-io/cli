import {exitCodes} from '@sanity/cli-core/ExitCodes'
import {mockApi, testCommand} from '@sanity/cli-test'
import {cleanAll, pendingMocks} from 'nock'
import {afterEach, describe, expect, test, vi} from 'vitest'

import {HOOK_API_VERSION} from '../../../actions/hook/constants.js'
import {Delete} from '../delete.js'

vi.mock('@sanity/cli-core/ux', async () => {
  const actual = await vi.importActual<typeof import('@sanity/cli-core/ux')>('@sanity/cli-core/ux')
  return {
    ...actual,
    select: vi.fn(),
  }
})

const hasBlueprintConfig = vi.hoisted(() => vi.fn())
vi.mock('../../../util/checkoutBlueprint.js', () => ({hasBlueprintConfig}))

const testProjectId = 'test-project'

const defaultMocks = {
  cliConfig: {api: {projectId: testProjectId}},
  isInteractive: true,
  projectRoot: {
    directory: '/test/path',
    path: '/test/path/sanity.config.ts',
    type: 'studio' as const,
  },
  token: 'test-token',
}

const mockSelect = vi.mocked(await import('@sanity/cli-core/ux')).select

describe('#delete', () => {
  afterEach(() => {
    vi.clearAllMocks()
    const pending = pendingMocks()
    cleanAll()
    expect(pending, 'pending mocks').toEqual([])
  })

  test('blocks a direct delete in Blueprints mode even with an explicit project', async () => {
    hasBlueprintConfig.mockReturnValueOnce(true)

    const {error} = await testCommand(
      Delete,
      ['test-hook', '--blueprints', '--project', testProjectId],
      {
        mocks: defaultMocks,
      },
    )

    expect(error?.message).toContain('--no-blueprints')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
  })

  test('deletes a hook by name with --no-blueprints', async () => {
    const mockHook = {
      dataset: 'production',
      id: 'hook1',
      name: 'test-hook',
      type: 'document' as const,
      url: 'https://example.com/webhook',
    }

    // Mock the hooks list API call
    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, [mockHook])

    // Mock the delete API call
    mockApi({
      apiVersion: HOOK_API_VERSION,
      method: 'delete',
      uri: '/hooks/projects/test-project/hook1',
    }).reply(200)

    const {stdout} = await testCommand(Delete, ['test-hook', '--no-blueprints'], {
      mocks: defaultMocks,
    })

    expect(stdout).toContain('Hook deleted')
  })

  test('displays error when hook name not found', async () => {
    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, [
      {
        dataset: 'production',
        id: 'hook1',
        name: 'different-hook',
        type: 'document' as const,
        url: 'https://example.com/webhook',
      },
    ])

    const {error} = await testCommand(Delete, ['nonexistent-hook'], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Hook with name "nonexistent-hook" not found')
  })

  test('displays error when no hooks exist', async () => {
    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, [])

    const {error} = await testCommand(Delete, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('No hooks configured for this project')
  })

  test('prompts for hook selection when no name provided', async () => {
    const mockHooks = [
      {
        dataset: 'production',
        id: 'hook1',
        name: 'first-hook',
        type: 'document' as const,
        url: 'https://example.com/webhook1',
      },
      {
        dataset: 'staging',
        id: 'hook2',
        name: 'second-hook',
        type: 'transaction' as const,
        url: 'https://example.com/webhook2',
      },
    ]

    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, mockHooks)

    mockApi({
      apiVersion: HOOK_API_VERSION,
      method: 'delete',
      uri: '/hooks/projects/test-project/hook2',
    }).reply(200)

    mockSelect.mockResolvedValueOnce('hook2')

    const {stdout} = await testCommand(Delete, [], {mocks: defaultMocks})

    expect(mockSelect).toHaveBeenCalledWith({
      choices: [
        {name: 'first-hook', value: 'hook1'},
        {name: 'second-hook', value: 'hook2'},
      ],
      message: 'Select hook to delete',
    })
    expect(stdout).toContain('Hook deleted')
  })

  test('requires a hook name without prompting in unattended mode', async () => {
    const {error} = await testCommand(Delete, [], {
      mocks: {...defaultMocks, isInteractive: false},
    })

    expect(error?.message).toBe('Webhook name is required. Pass the name as an argument.')
    expect(error?.oclif?.exit).toBe(exitCodes.USAGE_ERROR)
    expect(mockSelect).not.toHaveBeenCalled()
  })

  test('handles API error when fetching hooks', async () => {
    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(500, {message: 'Internal Server Error'})

    const {error} = await testCommand(Delete, [], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Failed to fetch hooks')
  })

  test('handles API error when deleting hook', async () => {
    const mockHook = {
      dataset: 'production',
      id: 'hook1',
      name: 'test-hook',
      type: 'document' as const,
      url: 'https://example.com/webhook',
    }

    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, [mockHook])

    mockApi({
      apiVersion: HOOK_API_VERSION,
      method: 'delete',
      uri: '/hooks/projects/test-project/hook1',
    }).reply(500, {message: 'Internal Server Error'})

    const {error} = await testCommand(Delete, ['test-hook'], {mocks: defaultMocks})

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Hook deletion failed')
  })

  test('throws error when no project ID is found', async () => {
    const {error} = await testCommand(Delete, [], {
      mocks: {
        ...defaultMocks,
        cliConfig: {api: {projectId: undefined}},
      },
    })

    expect(error).toBeInstanceOf(Error)
    expect(error?.message).toContain('Unable to determine project ID')
  })

  test('handles case insensitive hook name matching', async () => {
    const mockHook = {
      dataset: 'production',
      id: 'hook1',
      name: 'Test-Hook-Name',
      type: 'document' as const,
      url: 'https://example.com/webhook',
    }

    mockApi({
      apiVersion: HOOK_API_VERSION,
      uri: '/hooks/projects/test-project',
    }).reply(200, [mockHook])

    mockApi({
      apiVersion: HOOK_API_VERSION,
      method: 'delete',
      uri: '/hooks/projects/test-project/hook1',
    }).reply(200)

    const {stdout} = await testCommand(Delete, ['test-hook-name'], {mocks: defaultMocks})

    expect(stdout).toContain('Hook deleted')
  })
})
