import {describe, expect, it} from 'vitest'

import {selectEvalCases} from '../config.js'

const cases = ['active/check', 'fixture/first', 'fixture/second', 'fixture-adjacent/check']
const optInSuites = new Set(['fixture'])

describe('selectEvalCases', () => {
  it('runs default suites when no selector is given', () => {
    expect(selectEvalCases(cases, optInSuites)).toEqual(['active/check', 'fixture-adjacent/check'])
  })

  it('includes an opt-in suite when it is selected by name', () => {
    expect(selectEvalCases(cases, optInSuites, 'fixture')).toEqual([
      'fixture/first',
      'fixture/second',
    ])
  })

  it('includes a single opt-in case by its full name', () => {
    expect(selectEvalCases(cases, optInSuites, 'fixture/second')).toEqual(['fixture/second'])
  })
})
