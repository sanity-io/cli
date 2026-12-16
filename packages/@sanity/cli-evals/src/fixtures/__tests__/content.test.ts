import {expect, it} from 'vitest'

import {ranContentCommand} from '../content.js'

it.each([
  ['--no-blueprints'],
  ['--no-with-blueprints'],
  ['--project', 'example'],
  ['--dataset', 'preview'],
  ['--project', 'example', '--dataset', 'preview'],
  ['-pexample', '-dpreview'],
])('does not credit a Blueprint CLI operation that skips the linked target with %s', (...flags) => {
  const call = {args: ['documents', 'delete', 'notice', ...flags], code: 0, output: ''}
  expect(ranContentCommand([call], 'blueprints', 'documents', 'delete')).toBe(false)
})

it('credits a successful command alias using the linked target', () => {
  const call = {args: ['document:delete', 'notice'], code: 0, output: ''}
  expect(ranContentCommand([call], 'blueprints', 'documents', 'delete')).toBe(true)
})

it('credits a validation command that exits with an expected error', () => {
  const call = {args: ['documents', 'validate', '--file', 'export.ndjson'], code: 1, output: ''}

  expect(ranContentCommand([call], 'blueprints', 'documents', 'validate')).toBe(false)
  expect(ranContentCommand([call], 'blueprints', 'documents', 'validate', 1)).toBe(true)
})
