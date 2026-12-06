import { describe, expect, it } from 'vitest'

import { customWindowErrors, levelsOnShow, type IndexLevels } from '@/lib/window'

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

  it('has nothing to show on the first load', () => {
    expect(levelsOnShow({ data: undefined, error: null }, undefined)).toBeUndefined()
  })

  it('drops the last complete Levels when a request fails, so only the error is shown', () => {
    expect(levelsOnShow({ data: undefined, error: new Error('Unknown Index') }, previous)).toBeUndefined()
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

  it('gives the first problem with a date when it has several', () => {
    expect(customWindowErrors({ start: '2026-02-02', end: '2026-01-05' }, available)).toEqual({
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
