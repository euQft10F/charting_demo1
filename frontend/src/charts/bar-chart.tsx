import { BarChart as BarSeries } from 'echarts/charts'
import { GridComponent, MarkLineComponent, TooltipComponent } from 'echarts/components'
import { format, init, use as registerParts, type ECharts } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { useEffect, useRef } from 'react'

import type { Series } from '@/lib/api'
import type { AxisSide } from '@/lib/axis-side'
import { CHART_THEME, strategyColor } from '@/lib/colors'
import { required } from '@/lib/required'
import type { StrategyValues } from '@/lib/strategies'

// Only the pieces this chart uses are bundled (ECharts' tree-shakable entry points).
registerParts([BarSeries, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer])

const AXIS_LABEL = { color: CHART_THEME.text, fontSize: 12 }
const NO_LINE = { axisLine: { show: false }, axisTick: { show: false } }

const upToTwoDecimals = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 })

/** Labels longer than this many characters go on two lines, so ten or so groups fit across a card. */
const ONE_LINE_LABEL = 12

/** A long category label split at the space nearest its middle, so the two lines come out even. */
function categoryLabel(label: string) {
  if (label.length <= ONE_LINE_LABEL) return label
  const middle = label.length / 2
  let split = -1
  for (let i = label.indexOf(' '); i !== -1; i = label.indexOf(' ', i + 1)) {
    if (split === -1 || Math.abs(i - middle) < Math.abs(split - middle)) split = i
  }
  return split === -1 ? label : `${label.slice(0, split)}\n${label.slice(split + 1)}`
}

/**
 * A solid line along 0, so bars above and below read against it. (`axisLine.onZero` would move the
 * category labels up to 0 too.)
 */
const ZERO_LINE = {
  silent: true,
  symbol: 'none',
  label: { show: false },
  lineStyle: { color: CHART_THEME.zeroLine, type: 'solid', width: 1 },
  data: [{ yAxis: 0 }],
}

/** One bar per category, in %, from values as fractions. */
const barSeries = ({ name, values }: Series, color: string) => ({
  type: 'bar',
  name,
  color,
  data: values.map((v) => v * 100),
  barCategoryGap: '30%',
  barGap: '0%',
})

interface TooltipItem {
  seriesName?: string
  axisValue?: string
  dataIndex?: number
  value: unknown
  color?: unknown
}

/**
 * Tooltip in the dashboard's card style, listing every series at the hovered category. ECharts takes
 * the content as an HTML string, so names are escaped; the Tailwind classes resolve because the
 * tooltip is rendered inside the page. Values always have two decimals, so they line up.
 */
function tooltipHtml(titles: string[] | null | undefined, params: TooltipItem | TooltipItem[]) {
  const items = Array.isArray(params) ? params : [params]
  const first = items.at(0)
  if (!first) return ''
  const title = titles?.[first.dataIndex ?? -1] ?? first.axisValue ?? ''
  const rows = items.map(
    (item) =>
      '<div class="flex items-center gap-2">' +
      `<span class="size-2.5 rounded-sm" style="background-color: ${String(item.color)}"></span>` +
      `<span>${format.encodeHTML(item.seriesName ?? '')}</span>` +
      `<span class="ml-auto pl-4 tabular-nums">${Number(item.value).toFixed(2)}%</span>` +
      '</div>',
  )
  return (
    `<div class="rounded-md border bg-card px-3 py-2 text-sm text-card-foreground shadow-md">` +
    `<div class="mb-1 font-medium">${format.encodeHTML(title)}</div>${rows.join('')}</div>`
  )
}

interface BarChartProps {
  /** One label per group of bars, left to right. */
  categories: string[]
  /** What the tooltip calls each group instead of its label; absent to use the label. */
  tooltipTitles?: string[] | null
  /** The Benchmark's value for each category, as a fraction. */
  benchmark: Series
  /** The Strategies in slot order, each with a value for each category, as fractions. */
  strategies: StrategyValues[]
  /** The side the value axis sits on. */
  axisSide: AxisSide
}

/** Grouped bars in %, the Benchmark grey and each Strategy in its colour, with the categories as axis labels. */
export function BarChart({ categories, tooltipTitles, benchmark, strategies, axisSide }: BarChartProps) {
  const container = useRef<HTMLDivElement>(null)
  const chart = useRef<ECharts>(null)

  useEffect(() => {
    const element = required(container.current)
    const instance = init(element)
    chart.current = instance
    // ECharts doesn't follow its container's size by itself.
    const observer = new ResizeObserver(() => instance.resize())
    observer.observe(element)
    return () => {
      observer.disconnect()
      instance.dispose()
    }
  }, [])

  // Runs after the effect above, so the instance always exists. Nothing zooms, so every change
  // simply replaces the whole option.
  useEffect(() => {
    required(chart.current).setOption(
      {
        // Animations make Window changes sluggish.
        animation: false,
        // `containLabel` keeps the axis labels inside the chart area.
        grid: { left: 8, right: 8, top: 8, bottom: 4, containLabel: true },
        tooltip: {
          trigger: 'axis',
          // Below the series (z 2), so it highlights behind the bars instead of washing them out.
          axisPointer: { type: 'shadow', z: 0, shadowStyle: { color: CHART_THEME.grid, opacity: 0.6 } },
          // The card styling comes from the formatter's own markup.
          backgroundColor: 'transparent',
          borderWidth: 0,
          padding: 0,
          extraCssText: 'box-shadow: none;',
          formatter: (params: TooltipItem | TooltipItem[]) => tooltipHtml(tooltipTitles, params),
        },
        xAxis: {
          type: 'category',
          data: categories,
          ...NO_LINE,
          // Every label is tried, but any that would still overlap its neighbour (a narrow card) is
          // dropped rather than drawn on top of it; the tooltip names the group either way.
          axisLabel: { ...AXIS_LABEL, interval: 0, hideOverlap: true, formatter: categoryLabel },
        },
        yAxis: {
          type: 'value',
          position: axisSide,
          ...NO_LINE,
          axisLabel: { ...AXIS_LABEL, formatter: (v: number) => `${upToTwoDecimals.format(v)}%` },
          splitLine: { lineStyle: { color: CHART_THEME.grid } },
        },
        series: [
          { ...barSeries(benchmark, CHART_THEME.benchmark), markLine: ZERO_LINE },
          ...strategies.map((s) => barSeries(s, strategyColor(s.slot))),
        ],
      },
      { notMerge: true },
    )
  }, [categories, tooltipTitles, benchmark, strategies, axisSide])

  return <div ref={container} className="h-full w-full" />
}
