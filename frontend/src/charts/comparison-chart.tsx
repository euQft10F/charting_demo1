import {
  createChart,
  createTextWatermark,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type LineSeriesPartialOptions,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { themedChartOptions, toData } from '@/charts/lightweight'
import { oppositeSide, type AxisSide } from '@/lib/axis-side'
import { CHART_THEME, strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** The upper pane holds the Levels, the lower one each Strategy's Cumulative Difference. */
const LEVELS_PANE = 0
const DIFFERENCE_PANE = 1

/** A line with the data it last drew, so unchanged data isn't redrawn. */
interface DrawnLine {
  series: ISeriesApi<'Line'>
  data: number[]
}

/** A Strategy's Level line and Cumulative Difference line. */
interface DrawnStrategy {
  levels: DrawnLine
  difference: DrawnLine
}

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  /** By Strategy name. */
  strategies: Map<string, DrawnStrategy>
}

/** A Strategy's Levels (rebased or raw) and Cumulative Difference in %, drawn in its slot colour. */
type StrategyLines = SlottedStrategy & { levels: number[]; difference: number[] }

interface ComparisonChartProps {
  dates: string[]
  /** Benchmark Levels, rebased or raw. */
  benchmark: number[]
  /** The Strategies in slot order. */
  strategies: StrategyLines[]
  /** Log (true) or linear (false) Level axis. */
  logScale: boolean
  /** The side both panes' value axes sit on. */
  axisSide: AxisSide
}

/**
 * The Comparison Chart: the Levels of the Benchmark and every Strategy, and below them, sharing the
 * time axis and crosshair, each Strategy's Cumulative Difference.
 */
export function ComparisonChart({ dates, benchmark, strategies, logScale, axisSide }: ComparisonChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    const chart = createChart(container.current!, themedChartOptions())
    chart.applyOptions({ layout: { panes: { separatorColor: CHART_THEME.grid } } })
    // Kept even while it has no lines, so it is always pane DIFFERENCE_PANE.
    const differencePane = chart.addPane(true)
    chart.panes()[LEVELS_PANE].setStretchFactor(2)
    differencePane.setStretchFactor(1)
    createTextWatermark(differencePane, {
      horzAlign: 'left',
      vertAlign: 'top',
      lines: [{ text: 'Cumulative Difference vs Benchmark (%)', color: CHART_THEME.text, fontSize: 12 }],
    })
    handles.current = {
      chart,
      benchmark: chart.addSeries(LineSeries, { color: CHART_THEME.benchmark, lineWidth: 2 }, LEVELS_PANE),
      strategies: new Map(),
    }
    return () => {
      chart.remove()
      handles.current = null
    }
  }, [])

  // Axis Side and log/linear only change options, so the zoom and Window are left alone. This and
  // the effects below run after the one above, so the handles always exist.
  useEffect(() => {
    const h = handles.current!
    h.benchmark.applyOptions({ priceScaleId: axisSide })
    for (const pane of [LEVELS_PANE, DIFFERENCE_PANE]) {
      h.chart.priceScale(axisSide, pane).applyOptions({ visible: true })
      h.chart.priceScale(oppositeSide(axisSide), pane).applyOptions({ visible: false })
    }
    h.chart
      .priceScale(axisSide, LEVELS_PANE)
      .applyOptions({ mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
  }, [axisSide, logScale])

  useEffect(() => {
    handles.current!.benchmark.setData(toData(dates, benchmark))
  }, [dates, benchmark])
  // Strategies added since the last render get their lines, removed ones lose theirs. A line's data
  // is only replaced when it changes, so toggling Rebase leaves the Cumulative Difference untouched.
  // Level lines are added after the Benchmark's, so they draw on top.
  useEffect(() => {
    const h = handles.current!
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, drawn] of h.strategies) {
      if (names.has(name)) continue
      h.chart.removeSeries(drawn.levels.series)
      h.chart.removeSeries(drawn.difference.series)
      h.strategies.delete(name)
    }
    for (const strategy of strategies) {
      let drawn = h.strategies.get(strategy.name)
      if (!drawn) {
        const line = (options: LineSeriesPartialOptions, pane: number) => ({
          series: h.chart.addSeries(LineSeries, { lineWidth: 2, ...options }, pane),
          data: [],
        })
        drawn = {
          levels: line({}, LEVELS_PANE),
          difference: line({ priceFormat: { type: 'percent' }, priceLineVisible: false }, DIFFERENCE_PANE),
        }
        h.strategies.set(strategy.name, drawn)
      }
      for (const key of ['levels', 'difference'] as const) {
        const { series, data } = drawn[key]
        series.applyOptions({ color: strategyColor(strategy.slot), priceScaleId: axisSide })
        if (data !== strategy[key]) series.setData(toData(dates, strategy[key]))
        drawn[key].data = strategy[key]
      }
    }
  }, [dates, strategies, axisSide])

  // Refit the time axis only when the Window changes, not on Rebase.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
