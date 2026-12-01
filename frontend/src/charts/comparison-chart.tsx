import {
  BaselineSeries,
  createChart,
  createTextWatermark,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type ITextWatermarkPluginApi,
  type Time,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { fadingAreaOptions, strategyLineOptions, themedChartOptions, toData } from '@/charts/lightweight'
import { StrategySeries } from '@/charts/strategy-series'
import { oppositeSide, type AxisSide } from '@/lib/axis-side'
import { CHART_THEME } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

/** The upper pane holds the Levels, the lower one the Cumulative Differences against the Reference. */
const LEVELS_PANE = 0
const DIFFERENCE_PANE = 1

/** The lower pane's series and label, which exist only while the pane is shown. */
interface DifferencePane {
  benchmark: ISeriesApi<'Baseline'>
  strategies: StrategySeries<'Baseline'>
  label: ITextWatermarkPluginApi<Time>
}

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  levels: StrategySeries<'Line'>
  difference: DifferencePane | null
}

/**
 * A Strategy's Levels (rebased or raw) and its Cumulative Difference in % against the Reference (null
 * when it is the Reference), drawn in its slot colour.
 */
type StrategyComparison = SlottedStrategy & { levels: number[]; difference: number[] | null }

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
      benchmark: chart.addSeries(LineSeries, strategyLineOptions(CHART_THEME.benchmark), LEVELS_PANE),
      levels: new StrategySeries(chart, LineSeries, strategyLineOptions, LEVELS_PANE),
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
    // Kept even while it has no series, so it is always pane DIFFERENCE_PANE.
    const pane = h.chart.addPane(true)
    h.chart.panes()[LEVELS_PANE].setStretchFactor(2)
    pane.setStretchFactor(1)
    // The Benchmark's area is added first, so the Strategies' draw on top of it.
    h.difference = {
      benchmark: h.chart.addSeries(BaselineSeries, fadingAreaOptions(CHART_THEME.benchmark), DIFFERENCE_PANE),
      strategies: new StrategySeries(h.chart, BaselineSeries, fadingAreaOptions, DIFFERENCE_PANE),
      label: createTextWatermark(pane, { horzAlign: 'left', vertAlign: 'top' }),
    }
    return () => {
      // Skipped when the whole chart is being removed.
      if (!handles.current) return
      h.chart.removePane(DIFFERENCE_PANE)
      h.difference = null
    }
  }, [showDifference])

  // Axis Side and log/linear only change options, so the zoom and Window are left alone.
  useEffect(() => {
    const h = handles.current!
    h.benchmark.applyOptions({ priceScaleId: axisSide })
    h.difference?.benchmark.applyOptions({ priceScaleId: axisSide })
    h.chart.panes().forEach((_, pane) => {
      h.chart.priceScale(axisSide, pane).applyOptions({ visible: true })
      h.chart.priceScale(oppositeSide(axisSide), pane).applyOptions({ visible: false })
    })
    h.chart
      .priceScale(axisSide, LEVELS_PANE)
      .applyOptions({ mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
  }, [axisSide, logScale, showDifference])

  useEffect(() => {
    handles.current!.benchmark.setData(toData(dates, benchmark))
  }, [dates, benchmark])
  // Adding or removing a Strategy only adds or removes its own line.
  useEffect(() => {
    handles.current!.levels.sync(dates, strategies.map((s) => ({ ...s, values: s.levels })), axisSide)
  }, [dates, strategies, axisSide])

  useEffect(() => {
    handles.current!.difference?.label.applyOptions({
      lines: [{ text: `Cumulative Difference vs ${reference} (%)`, color: CHART_THEME.text, fontSize: 12 }],
    })
  }, [reference, showDifference])
  useEffect(() => {
    handles.current!.difference?.benchmark.setData(benchmarkDifference ? toData(dates, benchmarkDifference) : [])
  }, [dates, benchmarkDifference, showDifference])
  // A series' data is only replaced when it changes, so toggling Rebase leaves the Cumulative
  // Differences untouched.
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
