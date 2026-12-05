import { PriceScaleMode, type IChartApi } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'

import { setLevelScaleMode } from '@/charts/lightweight'
import type { AxisSide } from '@/lib/axis-side'

/**
 * A stand-in for a Lightweight Charts chart's price scales, copying how the library (5.3.0) shares their
 * options: options applied to one pane's `left` or `right` scale are also kept chart-wide, and a pane
 * added later starts from the chart-wide ones.
 */
function fakeChart() {
  const initial = () => ({ left: { mode: PriceScaleMode.Normal }, right: { mode: PriceScaleMode.Normal } })
  const chartWide = initial()
  const panes = [initial()]
  const chart = {
    panes: () => panes,
    priceScale: (side: AxisSide, pane = 0) => ({
      applyOptions: (options: { mode: PriceScaleMode }) => {
        Object.assign(chartWide[side], options)
        Object.assign(panes[pane][side], options)
      },
    }),
  }
  return {
    chart: chart as unknown as IChartApi,
    addPane: () => panes.push(structuredClone(chartWide)),
    mode: (side: AxisSide, pane: number) => panes[pane][side].mode,
  }
}

const LEVELS = 0
const DIFFERENCE = 1

describe('setLevelScaleMode', () => {
  it('keeps a pane added while the Levels are on a log scale linear', () => {
    const { chart, addPane, mode } = fakeChart()
    setLevelScaleMode(chart, 'right', true)
    addPane()

    setLevelScaleMode(chart, 'right', true)

    expect(mode('right', LEVELS)).toBe(PriceScaleMode.Logarithmic)
    expect(mode('right', DIFFERENCE)).toBe(PriceScaleMode.Normal)
  })

  it('keeps only the Levels on a log scale when the Axis Side changes', () => {
    const { chart, addPane, mode } = fakeChart()
    setLevelScaleMode(chart, 'right', true)
    addPane()
    setLevelScaleMode(chart, 'right', true)

    setLevelScaleMode(chart, 'left', true)

    expect(mode('left', LEVELS)).toBe(PriceScaleMode.Logarithmic)
    expect(mode('left', DIFFERENCE)).toBe(PriceScaleMode.Normal)
  })

  it('leaves every pane linear once Log scale is turned off', () => {
    const { chart, addPane, mode } = fakeChart()
    setLevelScaleMode(chart, 'right', true)
    addPane()

    setLevelScaleMode(chart, 'right', false)

    expect(mode('right', LEVELS)).toBe(PriceScaleMode.Normal)
    expect(mode('right', DIFFERENCE)).toBe(PriceScaleMode.Normal)
  })
})
