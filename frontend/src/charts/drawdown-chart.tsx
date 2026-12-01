import { BaselineSeries, createChart, LineSeries, type AutoscaleInfo, type IChartApi, type ISeriesApi } from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { shadedAreaOptions, showSingleAxis, strategyLineOptions, themedChartOptions, toData } from '@/charts/lightweight'
import { StrategySeries, type StrategyValues } from '@/charts/strategy-series'
import type { AxisSide } from '@/lib/axis-side'
import { CHART_THEME } from '@/lib/colors'

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Baseline'>
  strategies: StrategySeries<'Line'>
}

/**
 * Drawdowns are never above 0, so the Drawdown axis tops out at 0. A Window with no Drawdown at all is
 * flat at 0, and its axis runs from -1 so there is room below.
 */
const drawdownAutoscale = {
  autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
    const info = original()
    if (!info?.priceRange) return info
    const minValue = info.priceRange.minValue < 0 ? info.priceRange.minValue : -1
    return { ...info, priceRange: { minValue, maxValue: 0 } }
  },
}

interface DrawdownChartProps {
  dates: string[]
  /** Benchmark Drawdown in %; undefined when no Benchmark is chosen. */
  benchmark?: number[]
  /** Each Strategy's Drawdown in %, in slot order. */
  strategies: StrategyValues[]
  axisSide: AxisSide
}

/**
 * The Drawdown Chart: the Benchmark's Drawdown as a grey area hanging from the 0 line, overlaid by a
 * line per Strategy so that up to five stay readable.
 */
export function DrawdownChart({ dates, benchmark, strategies, axisSide }: DrawdownChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    // No top margin: the top edge of the axis is exactly 0.
    const chart = createChart(
      container.current!,
      themedChartOptions({ scaleMargins: { top: 0, bottom: 0.1 } }),
    )
    // The Benchmark is added first, so the Strategy lines overlay it.
    handles.current = {
      chart,
      benchmark: chart.addSeries(BaselineSeries, {
        ...shadedAreaOptions(CHART_THEME.benchmark, CHART_THEME.benchmarkFill),
        ...drawdownAutoscale,
      }),
      strategies: new StrategySeries(chart, LineSeries, (color) => ({
        ...strategyLineOptions(color),
        priceFormat: { type: 'percent' },
        priceLineVisible: false,
        ...drawdownAutoscale,
      })),
    }
    return () => {
      chart.remove()
      handles.current = null
    }
  }, [])

  // This and the effects below run after the one above, so the handles always exist.
  useEffect(() => {
    handles.current!.benchmark.setData(benchmark ? toData(dates, benchmark) : [])
  }, [dates, benchmark])

  useEffect(() => {
    const h = handles.current!
    showSingleAxis(h.chart, axisSide, [h.benchmark])
  }, [axisSide])

  // Adding or removing a Strategy only adds or removes its own line.
  useEffect(() => {
    handles.current!.strategies.sync(dates, strategies, axisSide)
  }, [dates, strategies, axisSide])

  // Refit the time axis whenever the Window changes.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
