import type * as LightweightCharts from 'lightweight-charts'
import type { IChartApi } from 'lightweight-charts'
import { describe, expect, it, vi } from 'vitest'

import { addDifferencePane } from '@/charts/difference-pane'

// The real watermark needs a real pane.
vi.mock('lightweight-charts', async (importOriginal) => ({
  ...(await importOriginal<typeof LightweightCharts>()),
  createTextWatermark: () => ({ applyOptions: () => {} }),
}))

/** A stand-in for a Lightweight Charts chart that records what was done to it, in order. */
function fakeChart() {
  const calls: string[] = []
  const live = new Set<object>()
  const pane = { setStretchFactor: () => {} }
  const chart = {
    addPane: () => pane,
    panes: () => [pane, pane],
    addSeries: () => {
      const series = { applyOptions: () => {}, setData: () => {} }
      live.add(series)
      return series
    },
    removeSeries: (series: object) => {
      calls.push('removeSeries')
      live.delete(series)
    },
    removePane: () => {
      calls.push('removePane')
    },
  }
  return { chart: chart as unknown as IChartApi, calls, live }
}

describe('addDifferencePane', () => {
  it('removes its series before the pane, so none are left on the time axis', () => {
    const { chart, calls, live } = fakeChart()
    const difference = addDifferencePane(chart)
    difference.strategies.sync(
      ['2024-01-02', '2024-01-03'],
      [
        { name: 'A', slot: 0, values: [0, 1] },
        { name: 'B', slot: 1, values: [0, 2] },
      ],
      'right',
    )

    difference.remove()

    expect(live.size).toBe(0)
    expect(calls).toEqual(['removeSeries', 'removeSeries', 'removeSeries', 'removePane'])
  })
})
