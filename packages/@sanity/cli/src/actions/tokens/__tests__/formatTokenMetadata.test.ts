import {expect, test} from 'vitest'

import {formatTokenCreator, formatTokenDescription} from '../formatTokenMetadata.js'
import {type RobotCreator} from '../types.js'

test.each<{creator?: RobotCreator; expected: string}>([
  {expected: '-'},
  {creator: {id: null, type: 'service'}, expected: 'service'},
  {creator: {id: 'robot-1', type: 'robot'}, expected: 'robot:robot-1'},
  {creator: {id: 'user-1', type: 'user'}, expected: 'user:user-1'},
])('formats the creator as $expected', ({creator, expected}) => {
  expect(formatTokenCreator(creator)).toBe(expected)
})

test.each([
  [undefined, '-'],
  ['', '-'],
  [' \n\t ', '-'],
  ['  Build\n\tthe   site  ', 'Build the site'],
  ['a'.repeat(60), 'a'.repeat(60)],
  ['a'.repeat(61), `${'a'.repeat(59)}…`],
])('formats description %j', (description, expected) => {
  expect(formatTokenDescription(description)).toBe(expected)
})

test('truncates to the requested number of Unicode code points', () => {
  expect(formatTokenDescription('a🚀bc', 3)).toBe('a🚀…')
})
