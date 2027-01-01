import { describe, expect, it } from 'vitest'

import { MAX_STRATEGIES, type StrategySlots } from '@/lib/strategies'
import { applyUpload, repairSelection, type WindowSelection } from '@/lib/window-selection'

const slots = (...names: (string | null)[]): StrategySlots =>
  Array.from({ length: MAX_STRATEGIES }, (_, i) => names[i] ?? null)

const selection = (benchmark: string, strategies: StrategySlots): WindowSelection => ({
  benchmark,
  strategies,
  window: { preset: '3M', start: '', end: '' },
  typed: { start: '', end: '' },
})

const benchmark = (name: string) => ({ name, role: 'benchmark' as const })
const strategy = (name: string) => ({ name, role: 'strategy' as const })

describe('applyUpload', () => {
  const card = selection('Old', slots('A', 'B'))

  it('replaces the Benchmark and all the Strategies when both roles were uploaded', () => {
    expect(applyUpload(card, [benchmark('Mine'), strategy('One'), strategy('Two')])).toMatchObject({
      benchmark: 'Mine',
      strategies: slots('One', 'Two'),
    })
  })

  it('keeps the Strategies when only a Benchmark was uploaded', () => {
    expect(applyUpload(card, [benchmark('Mine')])).toMatchObject({ benchmark: 'Mine', strategies: slots('A', 'B') })
  })

  it('takes the new Benchmark out of the Strategies', () => {
    expect(applyUpload(card, [benchmark('A')])).toMatchObject({ benchmark: 'A', strategies: slots(null, 'B') })
  })

  it('makes the old Benchmark the Strategy when the new one was the only Strategy', () => {
    expect(applyUpload(selection('Old', slots('Mine')), [benchmark('Mine')])).toMatchObject({
      benchmark: 'Mine',
      strategies: slots('Old'),
    })
  })

  it('leaves a selection with no Benchmark as it is when the upload would take its only Strategy', () => {
    const alone = selection('', slots('Mine'))
    expect(applyUpload(alone, [benchmark('Mine')])).toMatchObject({ benchmark: '', strategies: slots('Mine') })
  })

  it('replaces all the Strategies and keeps the Benchmark when only Strategies were uploaded', () => {
    expect(applyUpload(card, [strategy('One'), strategy('Two')])).toMatchObject({
      benchmark: 'Old',
      strategies: slots('One', 'Two'),
    })
  })

  it('leaves an uploaded Strategy that was already selected in its slot, so it keeps its colour', () => {
    expect(applyUpload(selection('Old', slots('A', 'Two')), [strategy('One'), strategy('Two')])).toMatchObject({
      strategies: slots('One', 'Two'),
    })
  })

  it('never makes the kept Benchmark a Strategy as well', () => {
    expect(applyUpload(selection('One', slots('A')), [strategy('One'), strategy('Two')])).toMatchObject({
      benchmark: 'One',
      strategies: slots('Two'),
    })
    expect(applyUpload(selection('One', slots('A')), [strategy('One')])).toMatchObject({
      benchmark: 'One',
      strategies: slots('A'),
    })
  })

  it('keeps a Window preset', () => {
    expect(applyUpload(card, [strategy('One')]).window).toEqual(card.window)
  })

  it('returns a Custom Window to 1Y', () => {
    const custom = { ...card, window: { preset: 'Custom' as const, start: '2024-01-02', end: '2024-02-01' } }
    expect(applyUpload(custom, [strategy('One')]).window.preset).toBe('1Y')
  })
})

describe('repairSelection', () => {
  const indices = ['Alpha Equity', 'Gamma Momentum', 'A', 'B', 'C'].map((name) => ({
    name,
    start: '2020-01-01',
    end: '2024-12-31',
  }))

  it('leaves a selection of Indices that all exist as it is', () => {
    const valid = selection('A', slots('B', 'C'))
    expect(repairSelection(valid, indices)).toBe(valid)
    const withoutBenchmark = selection('', slots('B'))
    expect(repairSelection(withoutBenchmark, indices)).toBe(withoutBenchmark)
  })

  it('drops a missing Strategy, and the others keep their slots and so their colours', () => {
    expect(repairSelection(selection('A', slots('B', 'Gone', 'C')), indices)).toMatchObject({
      benchmark: 'A',
      strategies: slots('B', null, 'C'),
    })
  })

  it('puts the default Benchmark in place of a missing one', () => {
    expect(repairSelection(selection('Gone', slots('B')), indices)).toMatchObject({
      benchmark: 'Alpha Equity',
      strategies: slots('B'),
    })
  })

  it('brings back the default Strategy when none is left', () => {
    expect(repairSelection(selection('A', slots(null, 'Gone')), indices)).toMatchObject({
      benchmark: 'A',
      strategies: slots('Gamma Momentum'),
    })
    expect(repairSelection(selection('', slots('Gone')), indices)).toMatchObject({
      benchmark: '',
      strategies: slots('Gamma Momentum'),
    })
  })

  it('never makes the default Benchmark a Strategy as well', () => {
    expect(repairSelection(selection('Gone', slots('Alpha Equity', 'B')), indices)).toMatchObject({
      benchmark: 'Alpha Equity',
      strategies: slots(null, 'B'),
    })
    expect(repairSelection(selection('Gone', slots('Alpha Equity')), indices)).toMatchObject({
      benchmark: 'Alpha Equity',
      strategies: slots('Gamma Momentum'),
    })
  })

  it('makes the default Benchmark the Strategy when the default Strategy is the Benchmark', () => {
    expect(repairSelection(selection('Gamma Momentum', slots('Gone')), indices)).toMatchObject({
      benchmark: 'Gamma Momentum',
      strategies: slots('Alpha Equity'),
    })
  })

  it('takes on typed Custom dates that the repaired selection allows', () => {
    const custom: WindowSelection = {
      ...selection('A', slots('B', 'Gone')),
      window: { preset: 'Custom', start: '2024-01-02', end: '2024-02-01' },
      typed: { start: '2021-01-04', end: '2021-02-01' },
    }
    expect(repairSelection(custom, indices).window).toEqual({ preset: 'Custom', ...custom.typed })
  })
})
