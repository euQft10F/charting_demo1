import { describe, expect, it } from 'vitest'

import { customWindowErrors, levelsOnShow, resolveWindow, sliceLevels, type IndexLevels, type WindowChoice } from '@/lib/window'

describe('levelsOnShow', () => {
  const levels = (benchmark: string): IndexLevels => ({
    dates: ['2024-01-02'],
    benchmark: { name: benchmark, values: [100] },
    strategies: [],
  })
  const previous = levels('A')

  it('shows the selection’s own Levels once every Index has loaded', () => {
    const complete = levels('B')
    expect(levelsOnShow({ data: complete, error: null }, previous)).toBe(complete)
  })

  it('keeps the last complete Levels on show while a newly selected Index loads', () => {
    expect(levelsOnShow({ data: undefined, error: null }, previous)).toBe(previous)
  })

  it('drops the last complete Levels when a request fails, so only the error is shown', () => {
    expect(levelsOnShow({ data: undefined, error: new Error('Unknown Index') }, previous)).toBeUndefined()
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

describe('customWindowErrors', () => {
  const available = { start: '2020-01-02', end: '2025-12-31' }

  it('accepts a range inside the available history', () => {
    expect(customWindowErrors({ start: '2021-01-04', end: '2022-01-03' }, available)).toEqual({})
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
