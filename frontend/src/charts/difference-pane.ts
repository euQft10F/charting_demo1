import {
  BaselineSeries,
  createTextWatermark,
  type IChartApi,
  type ISeriesApi,
  type ITextWatermarkPluginApi,
  type Time,
} from 'lightweight-charts'

import { fadingAreaOptions } from '@/charts/lightweight'
import { StrategySeries } from '@/charts/strategy-series'
import { CHART_THEME } from '@/lib/colors'

/** The upper pane holds the Levels, the lower one the Cumulative Differences against the Reference. */
export const LEVELS_PANE = 0
export const DIFFERENCE_PANE = 1

/** The lower pane's series and label, which exist only while the pane is shown. */
export interface DifferencePane {
  benchmark: ISeriesApi<'Baseline'>
  strategies: StrategySeries<'Baseline'>
  label: ITextWatermarkPluginApi<Time>
  /** Removes the series and then the pane; the Levels pane takes the whole height. */
  remove: () => void
}

/** Adds the lower pane below the Levels, half their height. */
export function addDifferencePane(chart: IChartApi): DifferencePane {
  // Kept even while it has no series, so it is always pane DIFFERENCE_PANE.
  const pane = chart.addPane(true)
  chart.panes()[LEVELS_PANE].setStretchFactor(2)
  pane.setStretchFactor(1)
  // The Benchmark's area is added first, so the Strategies' draw on top of it.
  const benchmark = chart.addSeries(BaselineSeries, fadingAreaOptions(CHART_THEME.benchmark), DIFFERENCE_PANE)
  const strategies = new StrategySeries(chart, BaselineSeries, fadingAreaOptions, DIFFERENCE_PANE)
  return {
    benchmark,
    strategies,
    label: createTextWatermark(pane, { horzAlign: 'left', vertAlign: 'top' }),
    remove() {
      // Removing a pane leaves its series behind, with their dates still on the shared time axis.
      strategies.clear()
      chart.removeSeries(benchmark)
      chart.removePane(DIFFERENCE_PANE)
    },
  }
}
