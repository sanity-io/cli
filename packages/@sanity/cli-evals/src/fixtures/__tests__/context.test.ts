import {expect, test} from 'vitest'
import {z} from 'zod'

import {contextResult} from '../context.js'

test('checks Context JSON on stdout when stderr contains warnings', () => {
  const parsed = contextResult(
    [
      {
        args: ['context', 'mcp', 'get', 'fixture', '--json'],
        code: 0,
        output: '[WARN] Update available\n{\n  "id": "expected-endpoint"\n}\nWarning: update later',
        stdout: '{\n  "id": "expected-endpoint"\n}\n',
      },
    ],
    'blueprints',
    'context mcp get',
    z.object({id: z.string()}),
    ({id}) => id === 'expected-endpoint',
  )

  expect(parsed).toBe(true)
})
