import {createMockOutput} from '@sanity/cli-test/mocks/cli-core/SanityCommand'
import {describe, expect, onTestFinished, test, vi} from 'vitest'

import {toStderrOutput} from '../toStderrOutput.js'

describe('toStderrOutput', () => {
  test.each([['Port 3333 is in use'], [new Error('Port 3333 is in use')]])(
    'warns through logDiagnostic for %o',
    (input) => {
      const output = createMockOutput()

      const returned = toStderrOutput(output).warn(input)

      expect(output.logDiagnostic).toHaveBeenCalledWith('Warning: Port 3333 is in use')
      expect(output.warn).not.toHaveBeenCalled()
      expect(returned).toBe(input)
    },
  )

  test('writes log lines to stderr', () => {
    const output = createMockOutput()
    const stderr = vi.spyOn(process.stderr, 'write').mockReturnValue(true)
    onTestFinished(() => stderr.mockRestore())

    toStderrOutput(output).log('Starting dev server')

    expect(stderr).toHaveBeenCalledWith('Starting dev server\n')
    expect(output.log).not.toHaveBeenCalled()
  })
})
