import {
  createChart,
  LineSeries,
  type IChartApi,
  type IPrimitivePaneRenderer,
  type ISeriesApi,
  type ISeriesPrimitive,
  type SeriesAttachedParameter,
  type Time,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { lineOptions, showSingleAxis, themedChartOptions } from '@/charts/lightweight'
import { StrategySeries, syncLevels } from '@/charts/strategy-series'
import type { DrawdownPeriod } from '@/lib/api'
import type { AxisSide } from '@/lib/axis-side'
import { CHART_THEME } from '@/lib/colors'
import type { StrategyValues } from '@/lib/strategies'

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  strategies: StrategySeries<'Line'>
  bands: PeriodBands
}

type Target = Parameters<IPrimitivePaneRenderer['draw']>[0]

/** Series primitive shading each Drawdown Period as a full-height band, behind the series. */
class PeriodBands implements ISeriesPrimitive<Time> {
  private periods: DrawdownPeriod[] = []
  private attachedTo?: SeriesAttachedParameter<Time>
  private readonly views = [
    { zOrder: () => 'bottom' as const, renderer: () => ({ draw: (t: Target) => this.draw(t) }) },
  ]

  attached(param: SeriesAttachedParameter<Time>) {
    this.attachedTo = param
  }

  detached() {
    this.attachedTo = undefined
  }

  setPeriods(periods: DrawdownPeriod[]) {
    this.periods = periods
    this.attachedTo?.requestUpdate()
  }

  paneViews() {
    return this.views
  }

  private draw(target: Target) {
    const timeScale = this.attachedTo?.chart.timeScale()
    if (!timeScale) return
    target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, bitmapSize }) => {
      context.fillStyle = CHART_THEME.periodBand
      for (const { start, end } of this.periods) {
        const x1 = timeScale.timeToCoordinate(start as Time)
        const x2 = timeScale.timeToCoordinate(end as Time)
        // A Period whose dates are not on the chart (mid-refresh) is simply not drawn.
        if (x1 === null || x2 === null) continue
        const left = Math.round(x1 * horizontalPixelRatio)
        context.fillRect(left, 0, Math.round(x2 * horizontalPixelRatio) - left, bitmapSize.height)
      }
    })
  }
}

interface DrawdownPeriodsChartProps {
  dates: string[]
  /** Benchmark Levels, rebased or raw. */
  benchmark: number[]
  /** The Strategies in slot order. */
  strategies: StrategyValues[]
  /** Drawdown Periods to shade, peak to trough. */
  periods: DrawdownPeriod[]
  axisSide: AxisSide
}

/** The Drawdown Periods Chart: the Levels of the Benchmark and every Strategy, with shaded Periods. */
export function DrawdownPeriodsChart({
  dates,
  benchmark,
  strategies,
  periods,
  axisSide,
}: DrawdownPeriodsChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    const chart = createChart(container.current!, themedChartOptions())
    const benchmarkSeries = chart.addSeries(LineSeries, lineOptions(CHART_THEME.benchmark))
    const bands = new PeriodBands()
    benchmarkSeries.attachPrimitive(bands)
    handles.current = {
      chart,
      benchmark: benchmarkSeries,
      // Added after the Benchmark's line, so the Strategies' lines draw on top.
      strategies: new StrategySeries(chart, LineSeries, lineOptions),
      bands,
    }
    return () => {
      chart.remove()
      handles.current = null
    }
  }, [])

  // This and the effects below run after the one above, so the handles always exist.
  useEffect(() => {
    const h = handles.current!
    showSingleAxis(h.chart, axisSide, h.benchmark)
  }, [axisSide])

  useEffect(() => {
    const h = handles.current!
    syncLevels(h.benchmark, h.strategies, dates, benchmark, strategies, axisSide)
  }, [dates, benchmark, strategies, axisSide])
  useEffect(() => {
    handles.current!.bands.setPeriods(periods)
  }, [periods])

  // Refit the time axis only when the days on show change: not on Rebase, nor when the same days are
  // cut afresh, as they are when the list of Indices is reloaded.
  const firstDate = dates[0]
  const lastDate = dates.at(-1)
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [firstDate, lastDate, dates.length])

  return <div ref={container} className="h-full w-full" />
}
