import {
  BaselineSeries,
  createChart,
  type AutoscaleInfo,
  type BaselineSeriesPartialOptions,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts'
import { useEffect, useRef } from 'react'

import { shadedAreaOptions, showSingleAxis, themedChartOptions, toData } from '@/charts/lightweight'
import type { AxisSide } from '@/lib/axis-side'
import { CHART_THEME, strategyColor, withOpacity } from '@/lib/colors'

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Baseline'>
  strategy: ISeriesApi<'Baseline'>
}

/**
 * Drawdowns are never above 0, so the area hangs from the 0 line and the Drawdown axis tops out at 0. A
 * Window with no Drawdown at all is flat at 0, and its axis runs from -1 so there is room below.
 */
function drawdownSeriesOptions(line: string, fill: string): BaselineSeriesPartialOptions {
  return {
    ...shadedAreaOptions(line, fill, 2),
    autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
      const info = original()
      if (!info?.priceRange) return info
      const minValue = info.priceRange.minValue < 0 ? info.priceRange.minValue : -1
      return { ...info, priceRange: { minValue, maxValue: 0 } }
    },
  }
}

interface DrawdownChartProps {
  dates: string[]
  /** Benchmark Drawdown in %; undefined when no Benchmark is chosen. */
  benchmark?: number[]
  /** Strategy Drawdown in %; undefined when no Strategy is chosen. */
  strategy?: number[]
  /** The Strategy's slot, which picks its colour. */
  strategySlot: number
  axisSide: AxisSide
}

/** The Drawdown Chart: both Drawdowns, overlaid. */
export function DrawdownChart({ dates, benchmark, strategy, strategySlot, axisSide }: DrawdownChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    // No top margin: the top edge of the axis is exactly 0.
    const chart = createChart(
      container.current!,
      themedChartOptions({ scaleMargins: { top: 0, bottom: 0.1 } }),
    )
    // The Benchmark is added first, so the Strategy overlays it.
    handles.current = {
      chart,
      benchmark: chart.addSeries(
        BaselineSeries,
        drawdownSeriesOptions(CHART_THEME.benchmark, CHART_THEME.benchmarkFill),
      ),
      // Coloured by the effect below.
      strategy: chart.addSeries(BaselineSeries, drawdownSeriesOptions('transparent', 'transparent')),
    }
    return () => {
      chart.remove()
      handles.current = null
    }
  }, [])

  // This and the effects below run after the one above, so the handles always exist.
  useEffect(() => {
    const h = handles.current!
    showSingleAxis(h.chart, axisSide, [h.benchmark, h.strategy])
  }, [axisSide])

  useEffect(() => {
    const color = strategyColor(strategySlot)
    handles.current!.strategy.applyOptions(
      drawdownSeriesOptions(color, withOpacity(color, CHART_THEME.strategyFillOpacity)),
    )
  }, [strategySlot])

  useEffect(() => {
    handles.current!.benchmark.setData(benchmark ? toData(dates, benchmark) : [])
  }, [dates, benchmark])
  useEffect(() => {
    handles.current!.strategy.setData(strategy ? toData(dates, strategy) : [])
  }, [dates, strategy])

  // Refit the time axis whenever the Window changes.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
