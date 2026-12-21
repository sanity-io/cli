import {expect, test} from 'vitest'

import {
  formatTokenCreator,
  formatTokenDescription,
  sanitizeTokenDisplayText,
} from '../formatTokenMetadata.js'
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
  ['\u001B[31mBuild\u001B[0m site', 'Build site'],
  ['ok\u001B]52;c;YWJj\u0007done', 'okdone'],
  ['\u001B]8;;https://example.com\u001B\\click\u001B]8;;\u001B\\', 'click'],
  ['\u009B31mred\u009B0m', 'red'],
  ['a\u0007\u0000b', 'ab'],
  ['\u001B]52;c;YWJj\u0007', '-'],
  ['a'.repeat(60), 'a'.repeat(60)],
  ['a'.repeat(61), `${'a'.repeat(59)}…`],
])('formats description %j', (description, expected) => {
  expect(formatTokenDescription(description)).toBe(expected)
})

test('truncates to the requested number of Unicode code points', () => {
  expect(formatTokenDescription('a🚀bc', 3)).toBe('a🚀…')
})

test('sanitizes control characters for single-line display', () => {
  expect(sanitizeTokenDisplayText('\u001B[31mDeploy\u001B[0m\u0007\nprod')).toBe('Deploy prod')
  expect(sanitizeTokenDisplayText(undefined)).toBe('')
})
