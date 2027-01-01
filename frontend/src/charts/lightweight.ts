import {
  PriceScaleMode,
  type BaselineSeriesPartialOptions,
  type ChartOptions,
  type DeepPartial,
  type IChartApi,
  type ISeriesApi,
  type LineSeriesPartialOptions,
  type PriceScaleOptions,
  type SeriesType,
} from 'lightweight-charts'

import { oppositeSide, type AxisSide } from '@/lib/axis-side'
import { CHART_THEME, withOpacity } from '@/lib/colors'

/** Lightweight Charts time-series data from parallel date and value arrays. */
export const toData = (dates: string[], values: number[]) =>
  dates.map((time, i) => ({ time, value: values[i] }))

/**
 * How the axis of a chart's Levels prints them: two decimals, except that below 1 it takes as many as
 * show four significant digits of the smallest Level, so that tiny Levels don't read as 0. `levels` is
 * one list per series on the axis; the format goes on all of them.
 */
export function levelPriceFormat(levels: number[][]) {
  const smallest = levels.reduce((low, values) => values.reduce((a, b) => Math.min(a, b), low), Infinity)
  // 100 is the most `toFixed` takes.
  const precision = smallest < 1 ? Math.min(Math.ceil(-Math.log10(smallest)) + 3, 100) : 2
  return {
    type: 'custom' as const,
    minMove: 10 ** -precision,
    formatter: (level: number) => level.toFixed(level !== 0 && Math.abs(level) < 1 ? precision : 2),
  }
}

/** The themed chart every Lightweight Charts chart starts from; `scale` applies to both value axes. */
export function themedChartOptions(scale: DeepPartial<PriceScaleOptions> = {}): DeepPartial<ChartOptions> {
  return {
    autoSize: true,
    layout: {
      background: { color: CHART_THEME.background },
      textColor: CHART_THEME.text,
      attributionLogo: false,
    },
    grid: { vertLines: { visible: false }, horzLines: { color: CHART_THEME.grid } },
    rightPriceScale: { borderVisible: false, visible: true, ...scale },
    leftPriceScale: { borderVisible: false, visible: true, ...scale },
    // Keep the same dates in view when the chart is resized (by default it keeps the bar spacing and
    // shows fewer dates), so a narrower chart still shows its whole Window.
    timeScale: { borderVisible: false, lockVisibleTimeRangeOnResize: true },
  }
}

/** A Level or Drawdown line in `color`. */
export const lineOptions = (color: string): LineSeriesPartialOptions => ({ color, lineWidth: 2 })

/**
 * A percent-valued area hanging from the 0 line, either side of 0, outlined in `line`. Its fill is
 * `fill` at the far edge of the pane, changing to `zeroFill` at the 0 line (flat by default).
 */
export function shadedAreaOptions(line: string, fill: string, zeroFill = fill): BaselineSeriesPartialOptions {
  return {
    baseValue: { type: 'price', price: 0 },
    topLineColor: line,
    topFillColor1: fill,
    topFillColor2: zeroFill,
    bottomLineColor: line,
    bottomFillColor1: zeroFill,
    bottomFillColor2: fill,
    lineWidth: 2,
    priceFormat: { type: 'percent' },
    priceLineVisible: false,
  }
}

/**
 * A shaded area in `color` whose fill fades out towards the 0 line, so overlapping areas stay readable.
 * Outlined in `line`, `color` itself by default.
 */
export const fadingAreaOptions = (color: string, line = color) =>
  shadedAreaOptions(line, withOpacity(color, 0.3), withOpacity(color, 0.02))

/**
 * Puts the Benchmark's series on the `side` axis of `pane` and shows only that axis; the other edge
 * stays empty. The Strategies' series are put on it by `StrategySeries.sync`.
 */
export function showSingleAxis(
  chart: IChartApi,
  side: AxisSide,
  benchmark: ISeriesApi<SeriesType>,
  pane = 0,
) {
  benchmark.applyOptions({ priceScaleId: side })
  chart.priceScale(side, pane).applyOptions({ visible: true })
  chart.priceScale(oppositeSide(side), pane).applyOptions({ visible: false })
}

/**
 * Makes the `side` axis of `levelsPane` log or linear, and keeps that axis of every other pane linear.
 * Lightweight Charts also merges options applied to one pane's `left` or `right` scale into the
 * chart-wide ones, which a new pane starts from, so call this again after adding a pane.
 */
export function setLevelScaleMode(chart: IChartApi, side: AxisSide, logScale: boolean, levelsPane = 0) {
  chart.panes().forEach((_, pane) => {
    const log = pane === levelsPane && logScale
    chart.priceScale(side, pane).applyOptions({ mode: log ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
  })
}
