import { describe, expect, it } from 'vitest'

import { periodsToShade } from '@/lib/drawdown-periods'

describe('periodsToShade', () => {
  const data = { periods: [{ start: '2024-01-02', end: '2024-02-01' }] }

  it('shades the Drawdown Periods of the Benchmark whose Levels are on show', () => {
    expect(periodsToShade({ data, isPlaceholderData: false }, 'A', 'A')).toEqual(data.periods)
  })

  it('shades none while another Benchmark’s Levels are still on show', () => {
    // The new Benchmark's Drawdown Periods can arrive before its Levels.
    expect(periodsToShade({ data, isPlaceholderData: false }, 'B', 'A')).toEqual([])
  })

  it('shades none while the previous request’s Drawdown Periods stand in for the new ones', () => {
    expect(periodsToShade({ data, isPlaceholderData: true }, 'A', 'A')).toEqual([])
  })

  it('shades none before the Drawdown Periods arrive', () => {
    expect(periodsToShade({ data: undefined, isPlaceholderData: false }, 'A', 'A')).toEqual([])
  })

  it('returns the same empty list every time, so the chart is not redrawn on each render', () => {
    const none = () => periodsToShade({ data: undefined, isPlaceholderData: false }, 'A', 'A')
    expect(none()).toBe(none())
  })
})
