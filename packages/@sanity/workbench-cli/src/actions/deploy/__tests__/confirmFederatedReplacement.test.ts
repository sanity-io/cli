import {exitCodes, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {confirmFederatedReplacement} from '../confirmFederatedReplacement.js'

const mockRequest = vi.hoisted(() => vi.fn())

vi.mock('@sanity/cli-core', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@sanity/cli-core')>()),
  getGlobalCliClient: vi.fn().mockResolvedValue({request: mockRequest}),
}))
vi.mock('@sanity/cli-core/ux', () => ({confirm: vi.fn()}))

const mockConfirm = vi.mocked(confirm)

// Brett returns `config` only for a `config.*` include (brett src/api/applications/shared/schemas.ts).
function setup({mfManifest, yes = false}: {mfManifest?: unknown; yes?: boolean}) {
  mockRequest.mockImplementation(async ({query, url}) => {
    if (url !== '/applications/app_k3x9') throw new Error(`unexpected request to ${url}`)

    return {
      id: 'app_k3x9',
      organizationId: 'oF5P8QpKU',
      title: 'Drop Desk',
      ...(query?.include === 'config.mfManifest' ? {config: mfManifest ? {mfManifest} : {}} : {}),
    }
  })
  const output = {
    error: vi.fn((message: string) => {
      throw new Error(message)
    }),
  } as unknown as Output
  const warn = vi.fn()
  const run = () => confirmFederatedReplacement({applicationId: 'app_k3x9', output, warn, yes})

  return {output, run, warn}
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('confirmFederatedReplacement', () => {
  test('skips the warning and prompt when the application has an mfManifest', async () => {
    const {run, warn} = setup({mfManifest: {id: 'drop-desk'}})

    await run()

    expect(warn).not.toHaveBeenCalled()
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('warns that the organization must use only the Dashboard beta and asks to replace the application', async () => {
    mockConfirm.mockResolvedValue(true)
    const {output, run, warn} = setup({})

    await run()

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Check that organization oF5P8QpKU uses only the Dashboard beta'),
    )
    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: 'Replace "Drop Desk" with this defineApplication app?',
    })
    expect(output.error).not.toHaveBeenCalled()
  })

  test('cancels the deploy with USER_ABORT when the replacement is declined', async () => {
    mockConfirm.mockResolvedValue(false)
    const {output, run} = setup({})

    await expect(run()).rejects.toThrow('Deploy cancelled. "Drop Desk" is unchanged.')
    expect(output.error).toHaveBeenCalledWith(expect.any(String), {exit: exitCodes.USER_ABORT})
  })

  test('skips the warning and prompt when the application is not found', async () => {
    const {run, warn} = setup({})
    mockRequest.mockRejectedValue({statusCode: 404})

    await run()

    expect(warn).not.toHaveBeenCalled()
    expect(mockConfirm).not.toHaveBeenCalled()
  })

  test('--yes warns without prompting', async () => {
    const {run, warn} = setup({yes: true})

    await run()

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('In CI, pass --yes'))
    expect(mockConfirm).not.toHaveBeenCalled()
  })
})
