import {
  BaselineSeries,
  createChart,
  createTextWatermark,
  LineSeries,
  PriceScaleMode,
  type IChartApi,
  type IPanePrimitive,
  type IPrimitivePaneRenderer,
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

/**
 * Pane primitive thickening the separator above its pane: Lightweight Charts draws pane separators
 * 1px wide, so this adds a 1px rule in the same colour just under it.
 */
class SeparatorRule implements IPanePrimitive<Time> {
  private readonly views = [
    {
      zOrder: () => 'top' as const,
      renderer: (): IPrimitivePaneRenderer => ({
        draw: (target) =>
          target.useBitmapCoordinateSpace(({ context, bitmapSize, verticalPixelRatio }) => {
            context.fillStyle = CHART_THEME.paneSeparator
            context.fillRect(0, 0, bitmapSize.width, Math.round(verticalPixelRatio))
          }),
      }),
    },
  ]

  paneViews() {
    return this.views
  }
}

interface ChartHandles {
  chart: IChartApi
  benchmark: ISeriesApi<'Line'>
  benchmarkDifference: ISeriesApi<'Baseline'>
  levels: StrategySeries<'Line'>
  differences: StrategySeries<'Baseline'>
  differenceLabel: ITextWatermarkPluginApi<Time>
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
  /** Log (true) or linear (false) Level axis. */
  logScale: boolean
  /** The side both panes' value axes sit on. */
  axisSide: AxisSide
}

/**
 * The Comparison Chart: the Levels of the Benchmark and every Strategy, and below them, sharing the
 * time axis and crosshair, every other Index's Cumulative Difference against the Reference.
 */
export function ComparisonChart({
  dates,
  benchmark,
  benchmarkDifference,
  strategies,
  reference,
  logScale,
  axisSide,
}: ComparisonChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles>(null)

  useEffect(() => {
    const chart = createChart(container.current!, themedChartOptions())
    chart.applyOptions({ layout: { panes: { separatorColor: CHART_THEME.paneSeparator } } })
    // Kept even while it has no series, so it is always pane DIFFERENCE_PANE.
    const differencePane = chart.addPane(true)
    chart.panes()[LEVELS_PANE].setStretchFactor(2)
    differencePane.setStretchFactor(1)
    differencePane.attachPrimitive(new SeparatorRule())
    // The Benchmark's series are added first, so the Strategies' draw on top of them.
    handles.current = {
      chart,
      benchmark: chart.addSeries(LineSeries, strategyLineOptions(CHART_THEME.benchmark), LEVELS_PANE),
      benchmarkDifference: chart.addSeries(
        BaselineSeries,
        fadingAreaOptions(CHART_THEME.benchmark),
        DIFFERENCE_PANE,
      ),
      levels: new StrategySeries(chart, LineSeries, strategyLineOptions, LEVELS_PANE),
      differences: new StrategySeries(chart, BaselineSeries, fadingAreaOptions, DIFFERENCE_PANE),
      differenceLabel: createTextWatermark(differencePane, { horzAlign: 'left', vertAlign: 'top' }),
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
    h.benchmarkDifference.applyOptions({ priceScaleId: axisSide })
    for (const pane of [LEVELS_PANE, DIFFERENCE_PANE]) {
      h.chart.priceScale(axisSide, pane).applyOptions({ visible: true })
      h.chart.priceScale(oppositeSide(axisSide), pane).applyOptions({ visible: false })
    }
    // Room at the top of the difference pane for its label, clear of the Levels above.
    h.chart.priceScale(axisSide, DIFFERENCE_PANE).applyOptions({ scaleMargins: { top: 0.22, bottom: 0.08 } })
    h.chart
      .priceScale(axisSide, LEVELS_PANE)
      .applyOptions({ mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal })
  }, [axisSide, logScale])

  useEffect(() => {
    handles.current!.differenceLabel.applyOptions({
      lines: [{ text: `Cumulative Difference vs ${reference} (%)`, color: CHART_THEME.text, fontSize: 12 }],
    })
  }, [reference])

  useEffect(() => {
    handles.current!.benchmark.setData(toData(dates, benchmark))
  }, [dates, benchmark])
  useEffect(() => {
    handles.current!.benchmarkDifference.setData(benchmarkDifference ? toData(dates, benchmarkDifference) : [])
  }, [dates, benchmarkDifference])

  // Adding or removing a Strategy only adds or removes its own series. A series' data is only
  // replaced when it changes, so toggling Rebase leaves the Cumulative Differences untouched.
  useEffect(() => {
    const h = handles.current!
    h.levels.sync(dates, strategies.map((s) => ({ ...s, values: s.levels })), axisSide)
    h.differences.sync(
      dates,
      strategies.flatMap((s) => (s.difference ? [{ ...s, values: s.difference }] : [])),
      axisSide,
    )
  }, [dates, strategies, axisSide])

  // Refit the time axis only when the Window changes, not on Rebase.
  useEffect(() => {
    handles.current!.chart.timeScale().fitContent()
  }, [dates])

  return <div ref={container} className="h-full w-full" />
}
