import { createChart, LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { addDifferencePane, DIFFERENCE_PANE, LEVELS_PANE, type DifferencePane } from '@/charts/difference-pane'
import {
  levelPriceFormat,
  lineOptions,
  setLevelScaleMode,
  showSingleAxis,
  themedChartOptions,
  toData,
} from '@/charts/lightweight'
import { StrategySeries } from '@/charts/strategy-series'
import type { AxisSide } from '@/lib/axis-side'
import { CHART_THEME } from '@/lib/colors'
import type { StrategyValues } from '@/lib/strategies'

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  levels: StrategySeries<'Line'>
  difference: DifferencePane | null
}

/**
 * A Strategy's Levels (`values`, rebased or raw) and its Cumulative Difference in % against the
 * Reference (null when it is the Reference), drawn in its slot colour.
 */
type StrategyComparison = StrategyValues & { difference: number[] | null }

interface ComparisonChartProps {
  dates: string[]
  /** Benchmark Levels, rebased or raw. */
  benchmark: number[]
  /** The Benchmark's Cumulative Difference in % against the Reference; null when it is the Reference. */
  benchmarkDifference: number[] | null
  /** The Strategies in slot order. */
  strategies: StrategyComparison[]
  /** The Reference's name, for the difference pane's label. */
  reference: string
  /** Show the lower pane of Cumulative Differences. */
  showDifference: boolean
  /** Log (true) or linear (false) Level axis. */
  logScale: boolean
  /** The side both panes' value axes sit on. */
  axisSide: AxisSide
}

/**
 * The Comparison Chart: the Levels of the Benchmark and every Strategy, and below them, sharing the
 * time axis and crosshair, every other Index's Cumulative Difference against the Reference (when shown).
 */
export function ComparisonChart({
  dates,
  benchmark,
  benchmarkDifference,
  strategies,
  reference,
  showDifference,
  logScale,
  axisSide,
}: ComparisonChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    const chart = createChart(container.current!, themedChartOptions())
    chart.applyOptions({ layout: { panes: { separatorColor: CHART_THEME.grid } } })
    // The Benchmark's line is added first, so the Strategies' draw on top of it.
    handles.current = {
      chart,
      benchmark: chart.addSeries(LineSeries, lineOptions(CHART_THEME.benchmark), LEVELS_PANE),
      levels: new StrategySeries(chart, LineSeries, lineOptions, LEVELS_PANE),
      difference: null,
    }
    return () => {
      chart.remove()
      handles.current = null
    }
  }, [])

  // The lower pane is made when shown and removed, with its series, when hidden; the Levels pane then
  // takes the whole height. This and the effects below run after the ones above, so the handles (and
  // the lower pane, while shown) always exist.
  useEffect(() => {
    const h = handles.current!
    if (!showDifference) return
    const difference = addDifferencePane(h.chart)
    h.difference = difference
    return () => {
      // Skipped when the whole chart is being removed.
      if (!handles.current) return
      difference.remove()
      h.difference = null
    }
  }, [showDifference])

  // Axis Side and log/linear only change options, so the zoom and Window are left alone. These are also
  // set again when the lower pane is added, which otherwise starts on the Levels' log scale.
  useEffect(() => {
    const h = handles.current!
    showSingleAxis(h.chart, axisSide, h.benchmark, LEVELS_PANE)
    if (h.difference) showSingleAxis(h.chart, axisSide, h.difference.benchmark, DIFFERENCE_PANE)
    setLevelScaleMode(h.chart, axisSide, logScale, LEVELS_PANE)
  }, [axisSide, logScale, showDifference])

  useEffect(() => {
    const h = handles.current!
    const priceFormat = levelPriceFormat([benchmark, ...strategies.map((s) => s.values)])
    h.benchmark.applyOptions({ priceFormat })
    h.benchmark.setData(toData(dates, benchmark))
    h.levels.sync(dates, strategies, axisSide, priceFormat)
  }, [dates, benchmark, strategies, axisSide])

  useEffect(() => {
    handles.current!.difference?.label.applyOptions({
      lines: [{ text: `Cumulative Difference vs ${reference} (%)`, color: CHART_THEME.text, fontSize: 12 }],
    })
  }, [reference, showDifference])
  useEffect(() => {
    handles.current!.difference?.benchmark.setData(benchmarkDifference ? toData(dates, benchmarkDifference) : [])
  }, [dates, benchmarkDifference, showDifference])
  useEffect(() => {
    handles.current!.difference?.strategies.sync(
      dates,
      strategies.flatMap((s) => (s.difference ? [{ ...s, values: s.difference }] : [])),
      axisSide,
    )
  }, [dates, strategies, axisSide, showDifference])

  // Refit the time axis only when the Window changes, not on Rebase.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
