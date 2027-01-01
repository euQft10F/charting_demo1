import { describe, expect, it } from 'vitest'

import { availableRange, customWindowErrors, cutToWindow, listedSpan, resolveWindow, sliceLevels, withTypedDates, type IndexLevels, type WindowChoice } from '@/lib/window'

describe('the dates of a selection', () => {
  const indices = [
    { name: 'Long', start: '2019-01-01', end: '2025-06-30' },
    { name: 'Late', start: '2022-03-01', end: '2025-12-31' },
    { name: 'Early', start: '2018-05-02', end: '2024-02-28' },
    { name: 'Gone', start: '2010-01-04', end: '2011-12-30' },
  ]

  it('runs from the latest start to the earliest end', () => {
    expect(availableRange(indices, ['Long', 'Late', 'Early'])).toEqual({ start: '2022-03-01', end: '2024-02-28' })
  })

  it('counts only the Strategies when there is no Benchmark', () => {
    expect(availableRange(indices, ['', 'Long', 'Late'])).toEqual({ start: '2022-03-01', end: '2025-06-30' })
  })

  it('is empty when one Index ends before another starts', () => {
    expect(availableRange(indices, ['Late', 'Gone'])).toBeNull()
  })

  it('still gives the latest start and earliest end then, for a Window to be resolved against', () => {
    expect(listedSpan(indices, ['Late', 'Gone'])).toEqual({ start: '2022-03-01', end: '2011-12-30' })
  })
})

describe('resolveWindow', () => {
  const available = { start: '2021-06-01', end: '2025-03-31' }

  it.each<[WindowChoice['preset'], string, string]>([
    ['1W', '2025-03-24', '2025-03-31'],
    ['1M', '2025-02-28', '2025-03-31'], // There is no Feb 31.
    ['3M', '2024-12-31', '2025-03-31'],
    ['1Y', '2024-03-31', '2025-03-31'],
    ['5Y', '2021-06-01', '2025-03-31'], // The history is shorter.
    ['Max', '2021-06-01', '2025-03-31'],
    ['Custom', '2022-01-03', '2022-02-03'],
  ])('%s runs from %s to %s', (preset, start, end) => {
    expect(resolveWindow({ preset, start: '2022-01-03', end: '2022-02-03' }, available)).toEqual({ start, end })
  })
})

describe('sliceLevels', () => {
  it('keeps the days from the start to the end, both included, for every Index', () => {
    const levels: IndexLevels = {
      dates: ['2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05'],
      benchmark: { name: 'A', values: [1, 2, 3, 4] },
      strategies: [{ name: 'B', values: [5, 6, 7, 8] }],
    }
    expect(sliceLevels(levels, { start: '2024-01-03', end: '2024-01-04' })).toEqual({
      dates: ['2024-01-03', '2024-01-04'],
      benchmark: { name: 'A', values: [2, 3] },
      strategies: [{ name: 'B', values: [6, 7] }],
    })
  })
})

describe('cutToWindow', () => {
  const indices = [
    { name: 'A', start: '2024-01-01', end: '2024-03-29' },
    { name: 'B', start: '2024-01-01', end: '2024-03-29' },
    { name: 'Old', start: '2023-01-02', end: '2023-12-29' },
  ]
  const levels: IndexLevels = {
    dates: ['2024-01-02', '2024-03-28', '2024-03-29'],
    benchmark: { name: 'A', values: [1, 2, 3] },
    strategies: [{ name: 'B', values: [4, 5, 6] }],
  }

  // While a newly selected Index loads, the chart still holds the previous selection's Levels.
  it('goes by the dates of the Indices the Levels are of', () => {
    expect(cutToWindow(levels, { preset: '1W', start: '', end: '' }, indices).dates).toEqual([
      '2024-03-28',
      '2024-03-29',
    ])
  })
})

describe('withTypedDates', () => {
  const window: WindowChoice = { preset: 'Custom', start: '2024-01-02', end: '2024-01-31' }
  const typed = { start: '2023-06-01', end: '2024-03-29' }

  it('takes on typed dates that the history allows', () => {
    const available = { start: '2023-01-02', end: '2024-03-29' }
    expect(withTypedDates(window, typed, available)).toEqual({ preset: 'Custom', ...typed })
  })

  it('keeps its dates while the typed ones can’t be used', () => {
    expect(withTypedDates(window, typed, { start: '2024-01-02', end: '2024-03-29' })).toBe(window)
  })

  it('leaves a preset alone', () => {
    const preset: WindowChoice = { ...window, preset: '1Y' }
    expect(withTypedDates(preset, typed, null)).toBe(preset)
  })
})

describe('customWindowErrors', () => {
  const available = { start: '2020-01-02', end: '2025-12-31' }

  it('accepts a range inside the available history', () => {
    expect(customWindowErrors({ start: '2021-01-04', end: '2022-01-03' }, available)).toEqual({})
  })

  it('finds no fault with the dates when there is no available history at all', () => {
    // The chart says that the selected Indices share no dates instead.
    expect(customWindowErrors({ start: '2021-01-04', end: '2022-01-03' }, null)).toEqual({})
  })

  it('asks for missing dates', () => {
    expect(customWindowErrors({ start: '', end: '' }, available)).toEqual({
      start: 'Choose a start date',
      end: 'Choose an end date',
    })
  })

  it('requires the end to come after the start', () => {
    expect(customWindowErrors({ start: '2022-01-03', end: '2022-01-03' }, available)).toEqual({
      end: 'End must be after start',
    })
  })

  it('keeps the Window inside the available history', () => {
    expect(customWindowErrors({ start: '2019-06-03', end: '2026-01-05' }, available)).toEqual({
      start: 'History starts 2020-01-02',
      end: 'History ends 2025-12-31',
    })
  })
})
