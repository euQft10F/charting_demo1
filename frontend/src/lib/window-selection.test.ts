import { describe, expect, it } from 'vitest'

import type { StrategySlots } from '@/lib/strategies'
import { applyUpload, type WindowSelection } from '@/lib/window-selection'

const slots = (...names: (string | null)[]): StrategySlots => Array.from({ length: 5 }, (_, i) => names[i] ?? null)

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
