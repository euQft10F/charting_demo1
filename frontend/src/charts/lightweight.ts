import {
  LineSeries,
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
import { CHART_THEME, strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** Lightweight Charts time-series data from parallel date and value arrays. */
export const toData = (dates: string[], values: number[]) =>
  dates.map((time, i) => ({ time, value: values[i] }))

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

/** A percent-valued area hanging from the 0 line: one line colour, one flat fill, either side of 0. */
export function shadedAreaOptions(line: string, fill: string, lineWidth: 1 | 2): BaselineSeriesPartialOptions {
  return {
    baseValue: { type: 'price', price: 0 },
    topLineColor: line,
    topFillColor1: fill,
    topFillColor2: fill,
    bottomLineColor: line,
    bottomFillColor1: fill,
    bottomFillColor2: fill,
    lineWidth,
    priceFormat: { type: 'percent' },
    priceLineVisible: false,
  }
}

/** A Strategy's values over the dates, drawn in its slot colour. */
export type StrategyValues = SlottedStrategy & { values: number[] }

/** One line per Strategy, by name, with the values it last drew. */
export type StrategyLines = Map<string, { line: ISeriesApi<'Line'>; values: number[] }>

/**
 * Keeps one line per Strategy: Strategies added since the last call get a line made with `options`,
 * removed ones lose theirs, and a line's data is only replaced when its values change. New lines are
 * added last, so they draw on top. Returns every line.
 */
export function syncStrategyLines(
  chart: IChartApi,
  drawn: StrategyLines,
  dates: string[],
  strategies: StrategyValues[],
  options: LineSeriesPartialOptions = {},
): ISeriesApi<'Line'>[] {
  const names = new Set(strategies.map((s) => s.name))
  for (const [name, { line }] of drawn) {
    if (names.has(name)) continue
    chart.removeSeries(line)
    drawn.delete(name)
  }
  for (const { name, slot, values } of strategies) {
    let d = drawn.get(name)
    if (!d) {
      d = { line: chart.addSeries(LineSeries, { lineWidth: 2, ...options }), values: [] }
      drawn.set(name, d)
    }
    d.line.applyOptions({ color: strategyColor(slot) })
    if (d.values !== values) d.line.setData(toData(dates, values))
    d.values = values
  }
  return [...drawn.values()].map((d) => d.line)
}

/** Puts every series on the `side` axis and shows only that axis; the other edge stays empty. */
export function showSingleAxis(chart: IChartApi, side: AxisSide, series: ISeriesApi<SeriesType>[]) {
  for (const s of series) s.applyOptions({ priceScaleId: side })
  chart.priceScale(side).applyOptions({ visible: true })
  chart.priceScale(oppositeSide(side)).applyOptions({ visible: false })
}
