import {expect, test} from 'vitest'

import {checkTargeting} from '../helpers.js'

const commands = {
  requireStackTarget: true,
  targetingCommands: [],
  taskCommands: ['datasets visibility get'],
}
const args = ['datasets', 'visibility', 'get', 'preview']

const explicitTargets = [
  ['--project', 'testproject'],
  ['--project-id=testproject'],
  ['-ptestproject'],
  ['--dataset=preview'],
  ['-d', 'preview'],
  ['--organization', 'testorg'],
].map((flags) => ({flags}))

test.each(explicitTargets)(
  'rejects explicit targets in Stack-targeting evals ($flags)',
  ({flags}) => {
    const calls = [[...args, ...flags]]
    expect(checkTargeting(calls, 'blueprints', commands)).toBe(false)
    expect(checkTargeting(calls, 'classic', commands)).toBe(true)
    expect(checkTargeting(calls, 'blueprints', {...commands, requireStackTarget: false})).toBe(true)
  },
)

test('accepts a default target and ignores arguments after the option separator', () => {
  expect(checkTargeting([[...args, '--blueprints']], 'blueprints', commands)).toBe(true)
  expect(checkTargeting([[...args, '--', '--project']], 'blueprints', commands)).toBe(true)
})
