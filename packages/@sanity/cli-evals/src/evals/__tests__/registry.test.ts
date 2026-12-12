import {describe, expect, it, vi} from 'vitest'

import {type EvalSuite, selectCases} from '../index.js'

const definition = {prepare: vi.fn(), rubric: 'The agent carried out the task.'}
const suites: EvalSuite[] = [
  {cases: {one: definition, two: definition}, name: 'first'},
  {cases: {one: definition}, name: 'second'},
]

describe('selectCases', () => {
  it('allows an empty registry when listing without filters', () => {
    expect(selectCases([])).toEqual([])
  })

  it('selects just the named case', () => {
    const selected = selectCases(suites, 'first', 'one')
    expect(selected.map(({name, suite}) => [suite.name, name])).toEqual([['first', 'one']])
  })

  it('rejects partial names instead of silently selecting cases', () => {
    expect(() => selectCases(suites, 'fir')).toThrow('No matching evals')
    expect(() => selectCases(suites, 'first', 'on')).toThrow('No matching evals')
  })

  it('requires a suite when a case name is shared', () => {
    expect(() => selectCases(suites, undefined, 'one')).toThrow('Choose one with --suite')
  })
})
