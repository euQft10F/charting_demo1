import { describe, expect, it } from 'vitest'

import { levelsOnShow, type IndexLevels } from '@/lib/window'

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
