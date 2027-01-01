import type {
  IChartApi,
  ISeriesApi,
  PriceFormat,
  SeriesDataItemTypeMap,
  SeriesDefinition,
  SeriesPartialOptionsMap,
} from 'lightweight-charts'

import { levelPriceFormat, toData } from '@/charts/lightweight'
import type { AxisSide } from '@/lib/axis-side'
import { strategyColor } from '@/lib/colors'
import type { StrategyValues } from '@/lib/strategies'

/** Series drawn from one value per date. */
type ValueSeriesType = 'Line' | 'Baseline'

/** One series per Strategy on a Lightweight Charts chart, kept in step with the selected Strategies. */
export class StrategySeries<T extends ValueSeriesType> {
  /** The series drawn for each Strategy, by name. */
  private readonly drawn = new Map<string, ISeriesApi<T>>()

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

  /** Removes every series drawn; the next `sync` draws fresh ones. */
  clear() {
    for (const series of this.drawn.values()) this.chart.removeSeries(series)
    this.drawn.clear()
  }

  /**
   * Strategies added since the last call get a series and removed ones lose theirs; the others keep
   * theirs. New series are added last, so they draw on top. Every series is styled for its slot, put on
   * the `axisSide` axis and given its values. `priceFormat` replaces the style's, when given.
   */
  sync(dates: string[], strategies: StrategyValues[], axisSide: AxisSide, priceFormat?: PriceFormat) {
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, series] of this.drawn) {
      if (names.has(name)) continue
      this.chart.removeSeries(series)
      this.drawn.delete(name)
    }
    for (const { name, slot, values } of strategies) {
      let series = this.drawn.get(name)
      if (!series) {
        series = this.chart.addSeries(this.definition, {}, this.pane)
        this.drawn.set(name, series)
      }
      series.applyOptions({
        ...this.style(strategyColor(slot)),
        priceScaleId: axisSide,
        ...(priceFormat && { priceFormat }),
      })
      series.setData(toData(dates, values) as SeriesDataItemTypeMap[T][])
    }
  }
}

/** Gives a chart of Levels its Benchmark's and Strategies' values, all printed the same way. */
export function syncLevels(
  benchmarkSeries: ISeriesApi<'Line'>,
  strategySeries: StrategySeries<'Line'>,
  dates: string[],
  benchmark: number[],
  strategies: StrategyValues[],
  axisSide: AxisSide,
) {
  const priceFormat = levelPriceFormat([benchmark, ...strategies.map((s) => s.values)])
  benchmarkSeries.applyOptions({ priceFormat })
  benchmarkSeries.setData(toData(dates, benchmark))
  strategySeries.sync(dates, strategies, axisSide, priceFormat)
}
