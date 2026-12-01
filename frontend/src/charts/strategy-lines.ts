import { LineSeries, type IChartApi, type ISeriesApi, type LineSeriesPartialOptions } from 'lightweight-charts'

import { toData } from '@/charts/lightweight'
import type { AxisSide } from '@/lib/axis-side'
import { strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** A Strategy's values over the dates (Levels, Drawdown, ...), drawn in its slot colour. */
export type StrategyValues = SlottedStrategy & { values: number[] }

/** One line per Strategy on a Lightweight Charts chart, kept in step with the selected Strategies. */
export class StrategyLines {
  /** The line drawn for each Strategy, by name, with the values it last drew. */
  private readonly drawn = new Map<string, { line: ISeriesApi<'Line'>; values: number[] }>()

  private readonly chart: IChartApi
  private readonly options: LineSeriesPartialOptions
  private readonly pane: number

  /** New lines are made with `options`, in pane `pane`. */
  constructor(chart: IChartApi, options: LineSeriesPartialOptions = {}, pane = 0) {
    this.chart = chart
    this.options = options
    this.pane = pane
  }

  /**
   * Strategies added since the last call get a line, removed ones lose theirs; a line's data is only
   * replaced when its values change. New lines are added last, so they draw on top. Every line sits on
   * the `axisSide` axis.
   */
  sync(dates: string[], strategies: StrategyValues[], axisSide: AxisSide) {
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, { line }] of this.drawn) {
      if (names.has(name)) continue
      this.chart.removeSeries(line)
      this.drawn.delete(name)
    }
    for (const { name, slot, values } of strategies) {
      let drawn = this.drawn.get(name)
      if (!drawn) {
        drawn = {
          line: this.chart.addSeries(LineSeries, { lineWidth: 2, ...this.options }, this.pane),
          values: [],
        }
        this.drawn.set(name, drawn)
      }
      drawn.line.applyOptions({ color: strategyColor(slot), priceScaleId: axisSide })
      if (drawn.values !== values) drawn.line.setData(toData(dates, values))
      drawn.values = values
    }
  }
}
