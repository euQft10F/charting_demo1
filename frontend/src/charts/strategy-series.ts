import type {
  IChartApi,
  ISeriesApi,
  SeriesDataItemTypeMap,
  SeriesDefinition,
  SeriesPartialOptionsMap,
} from 'lightweight-charts'

import { toData } from '@/charts/lightweight'
import type { AxisSide } from '@/lib/axis-side'
import { strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** A Strategy's values over the dates (Levels, Drawdown, ...), drawn in its slot colour. */
export type StrategyValues = SlottedStrategy & { values: number[] }

/** Series drawn from one value per date. */
type ValueSeriesType = 'Line' | 'Baseline'

/** One series per Strategy on a Lightweight Charts chart, kept in step with the selected Strategies. */
export class StrategySeries<T extends ValueSeriesType> {
  /** The series drawn for each Strategy, by name, with the slot, axis and values it last drew. */
  private readonly drawn = new Map<
    string,
    { series: ISeriesApi<T>; slot?: number; axisSide?: AxisSide; values?: number[] }
  >()

  private readonly chart: IChartApi
  private readonly definition: SeriesDefinition<T>
  private readonly style: (color: string) => SeriesPartialOptionsMap[T]
  private readonly pane: number

  /** New series are `definition`s in pane `pane`, styled by `style` from their Strategy's slot colour. */
  constructor(
    chart: IChartApi,
    definition: SeriesDefinition<T>,
    style: (color: string) => SeriesPartialOptionsMap[T],
    pane = 0,
  ) {
    this.chart = chart
    this.definition = definition
    this.style = style
    this.pane = pane
  }

  /**
   * Strategies added since the last call get a series, removed ones lose theirs; a series' data is
   * only replaced when its values change, and its options only when its slot or axis does. New series
   * are added last, so they draw on top. Every series sits on the `axisSide` axis.
   */
  sync(dates: string[], strategies: StrategyValues[], axisSide: AxisSide) {
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, { series }] of this.drawn) {
      if (names.has(name)) continue
      this.chart.removeSeries(series)
      this.drawn.delete(name)
    }
    for (const { name, slot, values } of strategies) {
      let drawn = this.drawn.get(name)
      if (!drawn) {
        drawn = { series: this.chart.addSeries(this.definition, {}, this.pane) }
        this.drawn.set(name, drawn)
      }
      if (drawn.slot !== slot || drawn.axisSide !== axisSide) {
        drawn.series.applyOptions({ ...this.style(strategyColor(slot)), priceScaleId: axisSide })
        drawn.slot = slot
        drawn.axisSide = axisSide
      }
      if (drawn.values !== values) drawn.series.setData(toData(dates, values) as SeriesDataItemTypeMap[T][])
      drawn.values = values
    }
  }
}
