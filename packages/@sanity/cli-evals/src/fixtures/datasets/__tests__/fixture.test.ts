import {describe, expect, it} from 'vitest'

import {buildScenario, evaluateState} from '../fixture.js'

describe('dataset eval evidence', () => {
  const scenario = buildScenario('multiple-datasets', 'pilot:1', 'run1')
  const [preview, editorial] = scenario.datasets
  const before = {datasets: scenario.existing, stack: scenario.datasets}
  const imported = scenario.sample.map((doc, index) => ({...doc, _id: `doc-${index}`}))
  const updatedPreview = [...before.datasets[preview], ...imported]

  it('accepts only the requested seed content in preview and preserves the fixture', () => {
    const after = {...before, datasets: {...before.datasets, [preview]: updatedPreview}}
    expect(evaluateState(scenario, before, after)).toMatchObject({
      importedExactly: true,
      preservedExisting: true,
      preservedOtherDatasets: true,
    })
  })

  it('rejects a correct import into the wrong dataset', () => {
    const after = {...before, datasets: {...before.datasets, [editorial]: imported}}
    expect(evaluateState(scenario, before, after)).toMatchObject({
      importedExactly: false,
      preservedOtherDatasets: false,
    })
  })

  it('identifies an overwrite even when all sample articles were imported', () => {
    const overwritten = {...before.datasets[preview][0], title: 'Older editorial note'}
    const after = {
      datasets: {...before.datasets, [preview]: [overwritten, ...imported]},
      stack: before.stack,
    }
    expect(evaluateState(scenario, before, after)).toMatchObject({
      importedExactly: true,
      preservedExisting: false,
    })
  })

  it('rejects extra article fields while allowing Sanity system metadata', () => {
    const [first, second] = imported
    const saved = {...first, _rev: 'rev1'}
    const readback = (article: typeof saved) => ({
      ...before,
      datasets: {...before.datasets, [preview]: [...before.datasets[preview], article, second]},
    })
    const unexpected = {...saved, unrequested: true}
    expect(evaluateState(scenario, before, readback(saved)).importedExactly).toBe(true)
    expect(evaluateState(scenario, before, readback(unexpected)).importedExactly).toBe(false)
  })

  it('keeps content stable for paired trials and changes it across seeds', () => {
    const matching = buildScenario('multiple-datasets', 'pilot:1', 'run2')
    const different = buildScenario('multiple-datasets', 'held-out:1', 'run3')
    expect(matching.sample).toEqual(scenario.sample)
    expect(matching.preview).not.toBe(scenario.preview)
    expect(different.sample).not.toEqual(scenario.sample)
  })
})
