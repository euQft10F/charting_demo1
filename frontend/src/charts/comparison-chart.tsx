import {
  BaselineSeries,
  createChart,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { shadedAreaOptions, themedChartOptions, toData } from '@/charts/lightweight'
import { oppositeSide, type AxisSide } from '@/lib/axis-side'
import { CHART_THEME, strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  /** One Level line per Strategy, by name, with the Levels it last drew. */
  strategies: Map<string, { line: ISeriesApi<'Line'>; levels: number[] }>
  difference: ISeriesApi<'Baseline'>
}

/** A Strategy's Levels, rebased or raw, drawn in its slot colour. */
type StrategyLine = SlottedStrategy & { levels: number[] }

interface ComparisonChartProps {
  dates: string[]
  /** Benchmark Levels, rebased or raw. */
  benchmark: number[]
  /** The Strategies in slot order. */
  strategies: StrategyLine[]
  /** Cumulative Difference in %. */
  difference: number[]
  /** Log (true) or linear (false) Level axis. */
  logScale: boolean
  /** The side the Level axis sits on; the Cumulative Difference axis takes the other. */
  axisSide: AxisSide
}

/** The Comparison Chart: the Levels of the Benchmark and every Strategy, plus a Cumulative Difference. */
export function ComparisonChart({
  dates,
  benchmark,
  strategies,
  difference,
  logScale,
  axisSide,
}: ComparisonChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    const chart = createChart(container.current!, themedChartOptions())
    // Added first so the Level lines draw on top of the shaded area.
    const differenceSeries = chart.addSeries(
      BaselineSeries,
      shadedAreaOptions(CHART_THEME.difference, CHART_THEME.differenceFill, 1),
    )
    handles.current = {
      chart,
      difference: differenceSeries,
      benchmark: chart.addSeries(LineSeries, { color: CHART_THEME.benchmark, lineWidth: 2 }),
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
    const differenceSide = oppositeSide(axisSide)
    h.benchmark.applyOptions({ priceScaleId: axisSide })
    h.difference.applyOptions({ priceScaleId: differenceSide })
    h.chart
      .priceScale(axisSide)
      .applyOptions({ mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
    h.chart.priceScale(differenceSide).applyOptions({ mode: PriceScaleMode.Normal })
  }, [axisSide, logScale])

  // Toggling Rebase only replaces the Level lines, not the Cumulative Difference.
  useEffect(() => {
    handles.current!.benchmark.setData(toData(dates, benchmark))
  }, [dates, benchmark])
  // Strategies added since the last render get a line, removed ones lose theirs; a line's data is
  // only replaced when its Levels change. Lines are added after the Benchmark's, so they draw on top.
  useEffect(() => {
    const h = handles.current!
    const names = new Set(strategies.map((s) => s.name))
    for (const [name, { line }] of h.strategies) {
      if (names.has(name)) continue
      h.chart.removeSeries(line)
      h.strategies.delete(name)
    }
    for (const { name, slot, levels } of strategies) {
      let drawn = h.strategies.get(name)
      if (!drawn) {
        drawn = { line: h.chart.addSeries(LineSeries, { lineWidth: 2 }), levels: [] }
        h.strategies.set(name, drawn)
      }
      drawn.line.applyOptions({ color: strategyColor(slot), priceScaleId: axisSide })
      if (drawn.levels !== levels) drawn.line.setData(toData(dates, levels))
      drawn.levels = levels
    }
  }, [dates, strategies, axisSide])
  useEffect(() => {
    handles.current!.difference.setData(toData(dates, difference))
  }, [dates, difference])

  // Refit the time axis only when the Window changes, not on Rebase.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
