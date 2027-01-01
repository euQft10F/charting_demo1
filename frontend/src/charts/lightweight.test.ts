import { PriceScaleMode, type IChartApi } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'

import { levelPriceFormat, setLevelScaleMode } from '@/charts/lightweight'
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
    setLevelScaleMode(chart, 'left', true)
    addPane()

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

describe('levelPriceFormat', () => {
  it.each([
    [[[100, 250.5], [1]], 100.5, '100.50'],
    [[[100], [0.5, 2]], 0.5, '0.5000'],
    [[[0.000000123456], [100]], 0.000000123456, '0.0000001235'],
    // Only a value below 1 needs the extra decimals, whatever else shares its axis.
    [[[0.000000123456], [100]], 100, '100.00'],
    [[[0.000000123456], [100]], 0, '0.00'],
    [[[]], 100, '100.00'],
  ])('prints, on an axis of %j, %d as %s', (levels, level, text) => {
    expect(levelPriceFormat(levels).formatter(level)).toBe(text)
  })

  // `toFixed` takes at most 100 decimals.
  it('still prints Levels too small to show', () => {
    expect(() => levelPriceFormat([[1e-200]]).formatter(1e-200)).not.toThrow()
  })

  it('lets the axis step as finely as it prints', () => {
    expect(levelPriceFormat([[100]]).minMove).toBeCloseTo(0.01)
    expect(levelPriceFormat([[0.000000123456]]).minMove).toBeCloseTo(1e-10, 12)
  })
})
