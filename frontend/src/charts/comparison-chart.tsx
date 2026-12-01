import {
  createChart,
  createTextWatermark,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { themedChartOptions, toData } from '@/charts/lightweight'
import { StrategyLines } from '@/charts/strategy-lines'
import { oppositeSide, type AxisSide } from '@/lib/axis-side'
import { CHART_THEME } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** The upper pane holds the Levels, the lower one each Strategy's Cumulative Difference. */
const LEVELS_PANE = 0
const DIFFERENCE_PANE = 1

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  levels: StrategyLines
  differences: StrategyLines
}

/** A Strategy's Levels (rebased or raw) and Cumulative Difference in %, drawn in its slot colour. */
type StrategyLevels = SlottedStrategy & { levels: number[]; difference: number[] }

interface ComparisonChartProps {
  dates: string[]
  /** Benchmark Levels, rebased or raw. */
  benchmark: number[]
  /** The Strategies in slot order. */
  strategies: StrategyLevels[]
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
      // Added after the Benchmark's line, so the Strategies' Level lines draw on top.
      levels: new StrategyLines(chart, {}, LEVELS_PANE),
      differences: new StrategyLines(
        chart,
        { priceFormat: { type: 'percent' }, priceLineVisible: false },
        DIFFERENCE_PANE,
      ),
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
  // Adding or removing a Strategy only adds or removes its own lines. A line's data is only replaced
  // when it changes, so toggling Rebase leaves the Cumulative Difference untouched.
  useEffect(() => {
    const h = handles.current!
    h.levels.sync(dates, strategies.map((s) => ({ ...s, values: s.levels })), axisSide)
    h.differences.sync(dates, strategies.map((s) => ({ ...s, values: s.difference })), axisSide)
  }, [dates, strategies, axisSide])

  // Refit the time axis only when the Window changes, not on Rebase.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
