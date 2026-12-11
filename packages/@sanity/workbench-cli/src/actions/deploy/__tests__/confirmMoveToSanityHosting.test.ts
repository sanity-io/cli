import {exitCodes, type Output} from '@sanity/cli-core'
import {confirm} from '@sanity/cli-core/ux'
import {beforeEach, describe, expect, test, vi} from 'vitest'

import {confirmMoveToSanityHosting} from '../confirmMoveToSanityHosting.js'

vi.mock('@sanity/cli-core/ux', () => ({confirm: vi.fn()}))

const mockConfirm = vi.mocked(confirm)

function setup({yes = false}: {yes?: boolean} = {}) {
  const output = {
    error: vi.fn((message: string) => {
      throw new Error(message)
    }),
  } as unknown as Output
  const warn = vi.fn()
  const run = () => confirmMoveToSanityHosting({output, title: 'Customer 360', warn, yes})

  return {output, run, warn}
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('confirmMoveToSanityHosting', () => {
  test('warns that the move cannot be undone and asks to move the application', async () => {
    mockConfirm.mockResolvedValue(true)
    const {output, run, warn} = setup()

    await run()

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('It cannot be moved back.'))
    expect(mockConfirm).toHaveBeenCalledWith({
      default: false,
      message: 'Move "Customer 360" to Sanity hosting?',
    })
    expect(output.error).not.toHaveBeenCalled()
  })

  test('cancels the deploy with USER_ABORT when the move is declined', async () => {
    mockConfirm.mockResolvedValue(false)
    const {output, run} = setup()

    await expect(run()).rejects.toThrow('Deploy cancelled. "Customer 360" is unchanged.')
    expect(output.error).toHaveBeenCalledWith(expect.any(String), {exit: exitCodes.USER_ABORT})
  })

  test('--yes warns without prompting', async () => {
    const {run, warn} = setup({yes: true})

    await run()

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('Pass --yes to skip this confirmation'),
    )
    expect(mockConfirm).not.toHaveBeenCalled()
  })
})
