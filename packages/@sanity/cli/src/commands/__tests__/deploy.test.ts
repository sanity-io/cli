import {defineDashboard, unstable_defineMediaLibrary} from '@sanity/workbench-cli'
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest'

import {createMockSanityCommand} from '../../../test/mockSanityCommand.js'

const {MockedSanityCommand, mocks} = createMockSanityCommand()
const hasBlueprintConfig = vi.hoisted(() => vi.fn())
const hasBlueprintConfigOutsideProject = vi.hoisted(() => vi.fn())
const usesResourceDiscovery = vi.hoisted(() => vi.fn())
vi.mock('../../util/checkoutBlueprint.js', () => ({
  hasBlueprintConfig,
  hasBlueprintConfigOutsideProject,
}))
vi.mock('../../server/resourceBindings.js', () => ({usesResourceDiscovery}))
vi.mock('@sanity/cli-core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@sanity/cli-core')>()
  return {...actual, SanityCommand: MockedSanityCommand}
})

const mockDeployApp = vi.hoisted(() => vi.fn())
const mockDeployDashboardConfig = vi.hoisted(() => vi.fn())
const mockDeployStudio = vi.hoisted(() => vi.fn())
const mockDetermineIsApp = vi.hoisted(() => vi.fn())
const mockDirIsEmptyOrNonExistent = vi.hoisted(() => vi.fn())
const mockGetWorkbench = vi.hoisted(() => vi.fn())
const mockResolveWorkbenchConfig = vi.hoisted(() => vi.fn())

vi.mock('@sanity/workbench-cli/deploy', () => ({
  getWorkbench: mockGetWorkbench,
  resolveWorkbenchConfig: mockResolveWorkbenchConfig,
}))

vi.mock('../../actions/deploy/deployApp.js', () => ({deployApp: mockDeployApp}))
vi.mock('../../actions/deploy/deployDashboardConfig.js', () => ({
  deployDashboardConfig: mockDeployDashboardConfig,
}))
vi.mock('../../actions/deploy/deployStudio.js', () => ({deployStudio: mockDeployStudio}))
vi.mock('../../util/determineIsApp.js', () => ({determineIsApp: mockDetermineIsApp}))
vi.mock('../../util/dirIsEmptyOrNonExistent.js', () => ({
  dirIsEmptyOrNonExistent: mockDirIsEmptyOrNonExistent,
}))

const {DeployCommand} = await import('../deploy.js')

describe('#deploy', () => {
  beforeEach(() => {
    hasBlueprintConfig.mockReturnValue(false)
    hasBlueprintConfigOutsideProject.mockReset().mockReturnValue(false)
    usesResourceDiscovery.mockReset().mockResolvedValue(false)
    mocks.SanityCmdGetCliConfig.mockResolvedValue({})
    mocks.SanityCmdGetProjectRoot.mockResolvedValue({
      directory: '/root',
      path: '/root/sanity.cli.ts',
    })
    mocks.SanityCmdIsUnattended.mockReturnValue(true)
    mockDetermineIsApp.mockReturnValue(false)
    mockDirIsEmptyOrNonExistent.mockResolvedValue(true)
    mockGetWorkbench.mockReturnValue(null)
    mockResolveWorkbenchConfig.mockReturnValue(null)
  })
  afterEach(() => vi.clearAllMocks())

  test.each([
    {flags: ['--blueprints'], nextCommand: 'deploy'},
    {flags: ['--blueprints', '--dry-run'], nextCommand: 'plan'},
  ])(
    'directs Blueprints users to $nextCommand before loading config',
    async ({flags, nextCommand}) => {
      hasBlueprintConfig.mockReturnValue(true)

      await expect(DeployCommand.run(flags)).rejects.toThrow(`sanity blueprints ${nextCommand}`)
      expect(mocks.SanityCmdGetCliConfig).not.toHaveBeenCalled()
      expect(mockDeployStudio).not.toHaveBeenCalled()
      expect(mockDeployApp).not.toHaveBeenCalled()
      expect(mockDeployDashboardConfig).not.toHaveBeenCalled()
    },
  )

  test('deploys a Studio directly with --no-blueprints in a Blueprint checkout', async () => {
    hasBlueprintConfig.mockReturnValue(true)

    await DeployCommand.run(['--no-blueprints'])

    expect(mockDeployStudio).toHaveBeenCalledOnce()
    expect(hasBlueprintConfigOutsideProject).not.toHaveBeenCalled()
  })

  test.each([
    {flags: [], nextCommand: 'deploy'},
    {flags: ['--dry-run'], nextCommand: 'plan'},
  ])(
    'warns about Classic fallback and points to Blueprint $nextCommand',
    async ({flags, nextCommand}) => {
      hasBlueprintConfigOutsideProject.mockReturnValue(true)

      await DeployCommand.run(flags)

      expect(hasBlueprintConfigOutsideProject).toHaveBeenCalledWith('/root')
      expect(mocks.SanityCmdOutputWarn).toHaveBeenCalledWith(
        `Running in Classic mode. A parent Blueprint is outside this project. To use it, run \`sanity blueprints ${nextCommand}\` from its directory.`,
      )
      expect(mockDeployStudio).toHaveBeenCalledOnce()
    },
  )

  test('stops direct deploy when the Studio needs an excluded Blueprint', async () => {
    hasBlueprintConfigOutsideProject.mockReturnValue(true)
    usesResourceDiscovery.mockResolvedValue(true)

    await expect(DeployCommand.run([])).rejects.toThrow(
      'This project uses `@sanity/blueprints/discovery`, which only works with its Blueprint. Deploy it with `sanity blueprints deploy` from the Blueprint directory.',
    )

    expect(mocks.SanityCmdGetCliConfig).not.toHaveBeenCalled()
    expect(mockDeployStudio).not.toHaveBeenCalled()
    expect(mocks.SanityCmdOutputWarn).not.toHaveBeenCalled()
  })

  test('routes apps to deployApp', async () => {
    mockDetermineIsApp.mockReturnValue(true)
    await DeployCommand.run([])
    expect(mockDeployApp).toHaveBeenCalledTimes(1)
    expect(mockDeployStudio).not.toHaveBeenCalled()
  })

  test('routes studios to deployStudio', async () => {
    mockDetermineIsApp.mockReturnValue(false)
    await DeployCommand.run([])
    expect(mockDeployStudio).toHaveBeenCalledTimes(1)
    expect(mockDeployApp).not.toHaveBeenCalled()
  })

  test('logs the build target for a custom output directory', async () => {
    await DeployCommand.run(['output'])
    expect(mocks.SanityCmdOutputLog).toHaveBeenCalledWith(expect.stringContaining('Building to'))
  })

  test('keeps stdout clean for the JSON payload — no build-target line with --json', async () => {
    await DeployCommand.run(['output', '--json'])
    expect(mocks.SanityCmdOutputLog).not.toHaveBeenCalledWith(
      expect.stringContaining('Building to'),
    )
  })

  test('forces yes downstream in unattended mode so nested steps cannot prompt', async () => {
    await DeployCommand.run([])
    expect(mockDeployStudio).toHaveBeenCalledWith(
      expect.objectContaining({flags: expect.objectContaining({yes: true})}),
    )
  })

  test('passes an explicit creation request to app deployment', async () => {
    mockDetermineIsApp.mockReturnValue(true)
    await DeployCommand.run(['--create', '--title', 'My App'])

    expect(mockDeployApp).toHaveBeenCalledWith(
      expect.objectContaining({
        flags: expect.objectContaining({create: true, title: 'My App', yes: true}),
      }),
    )
  })

  test('rejects --create for a studio before deployment', async () => {
    await DeployCommand.run(['--create'])
    expect(mocks.SanityCmdOutputError).toHaveBeenCalledWith(
      expect.stringContaining('For a studio, use --url'),
    )

    expect(mockDeployStudio).not.toHaveBeenCalled()
  })

  test.each([{deployment: {appId: 'existing-app'}}, {app: {id: 'legacy-app'}}])(
    'rejects --create with an app ID in %j',
    async (cliConfig) => {
      mockDetermineIsApp.mockReturnValue(true)
      mocks.SanityCmdGetCliConfig.mockResolvedValue(cliConfig)

      await DeployCommand.run(['--create'])
      expect(mocks.SanityCmdOutputError).toHaveBeenCalledWith(
        expect.stringContaining('Omit --create to deploy to that app'),
      )

      expect(mockDeployApp).not.toHaveBeenCalled()
    },
  )

  test.each([
    ['studio', false],
    ['app', true],
  ])('warns that --media-library-id is ignored for a %s deploy', async (_kind, isApp) => {
    mockDetermineIsApp.mockReturnValue(isApp)

    await DeployCommand.run(['--media-library-id', 'mlXYZ'])

    expect(mocks.SanityCmdOutputWarn).toHaveBeenCalledWith(
      '--media-library-id is ignored — it only applies when deploying a Media Library config',
    )
    expect(isApp ? mockDeployApp : mockDeployStudio).toHaveBeenCalledTimes(1)
  })

  test('warns that --media-library-id is ignored for a dashboard configuration deploy', async () => {
    mockDetermineIsApp.mockReturnValue(true)
    mockResolveWorkbenchConfig.mockReturnValue(
      defineDashboard({organizationId: 'org-1', src: './src/dashboard.ts'}),
    )

    await DeployCommand.run(['--media-library-id', 'mlXYZ'])

    expect(mocks.SanityCmdOutputWarn).toHaveBeenCalledWith(
      expect.stringContaining('--media-library-id is ignored'),
    )
    expect(mockDeployDashboardConfig).toHaveBeenCalledTimes(1)
  })

  test('does not warn about --media-library-id for a media library config deploy', async () => {
    mockDetermineIsApp.mockReturnValue(true)
    mockResolveWorkbenchConfig.mockReturnValue(
      unstable_defineMediaLibrary({fields: [], organizationId: 'org-1'}),
    )

    await DeployCommand.run(['--media-library-id', 'mlXYZ'])

    expect(mocks.SanityCmdOutputWarn).not.toHaveBeenCalled()
    expect(mockDeployApp).toHaveBeenCalledTimes(1)
  })

  test.each(['workbench', 'media library'])(
    'rejects --create for a %s configuration',
    async (kind) => {
      mockDetermineIsApp.mockReturnValue(true)
      if (kind === 'workbench') mockGetWorkbench.mockReturnValue({})
      else mockResolveWorkbenchConfig.mockReturnValue({})

      await DeployCommand.run(['--create'])
      expect(mocks.SanityCmdOutputError).toHaveBeenCalledWith(
        expect.stringContaining('Omit --create and run sanity deploy'),
      )

      expect(mockDeployApp).not.toHaveBeenCalled()
    },
  )
})
