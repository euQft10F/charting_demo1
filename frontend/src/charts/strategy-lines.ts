import { LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts'

import { toData } from '@/charts/lightweight'
import { strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** A Strategy's Levels, rebased or raw, drawn in its slot colour. */
export type StrategyLine = SlottedStrategy & { levels: number[] }

/** One Level line per Strategy on a Lightweight Charts chart, kept in step with the selected Strategies. */
export class StrategyLines {
  /** The line drawn for each Strategy, by name, with the Levels it last drew. */
  private readonly drawn = new Map<string, { line: ISeriesApi<'Line'>; levels: number[] }>()

  private readonly chart: IChartApi

  constructor(chart: IChartApi) {
    this.chart = chart
  }

  /**
   * Strategies added since the last call get a line, removed ones lose theirs; a line's data is only
   * replaced when its Levels change. Every line sits on the `priceScaleId` axis.
   */
  sync(dates: string[], strategies: StrategyLine[], priceScaleId: string) {
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, { line }] of this.drawn) {
      if (names.has(name)) continue
      this.chart.removeSeries(line)
      this.drawn.delete(name)
    }
    for (const { name, slot, levels } of strategies) {
      let drawn = this.drawn.get(name)
      if (!drawn) {
        drawn = { line: this.chart.addSeries(LineSeries, { lineWidth: 2 }), levels: [] }
        this.drawn.set(name, drawn)
      }
      drawn.line.applyOptions({ color: strategyColor(slot), priceScaleId })
      if (drawn.levels !== levels) drawn.line.setData(toData(dates, levels))
      drawn.levels = levels
    }
  }
}
