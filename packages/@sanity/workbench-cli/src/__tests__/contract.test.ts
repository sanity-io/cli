import {describe, expect, test} from 'vitest'

import {WebWorkerDeclarationSchema} from '../contract.js'

describe('WebWorkerDeclarationSchema', () => {
  test('accepts a worker declaration', () => {
    const parsed = WebWorkerDeclarationSchema.parse({
      name: 'unread',
      src: './src/worker.ts',
      title: 'Unread',
      type: 'worker',
    })
    expect(parsed.type).toBe('worker')
  })

  test('requires a title, which Brett stores on the interface', () => {
    const result = WebWorkerDeclarationSchema.safeParse({
      name: 'unread',
      src: './src/worker.ts',
      type: 'worker',
    })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toBe('Web worker `title` is required')
  })

  test('rejects a name with illegal characters', () => {
    expect(
      WebWorkerDeclarationSchema.safeParse({
        name: 'un read',
        src: './src/worker.ts',
        title: 'un read',
        type: 'worker',
      }).success,
    ).toBe(false)
  })

  test('rejects an unknown web worker type', () => {
    expect(
      WebWorkerDeclarationSchema.safeParse({name: 'unread', src: './src/worker.ts', type: 'cron'})
        .success,
    ).toBe(false)
  })
})
