import { describe, expect, it } from 'vitest'

import { periodsToShade } from '@/lib/drawdown-periods'

describe('periodsToShade', () => {
  const data = { periods: [{ start: '2024-01-02', end: '2024-02-01' }] }

  it('shades the Drawdown Periods of the selection whose Levels are on show', () => {
    expect(periodsToShade(data, false)).toEqual(data.periods)
  })

  it('shades none while a previous selection’s Levels are still on show', () => {
    // The new selection's Drawdown Periods can arrive before its Levels.
    expect(periodsToShade(data, true)).toEqual([])
  })

  it('shades none before the Drawdown Periods arrive', () => {
    expect(periodsToShade(undefined, false)).toEqual([])
  })
})
