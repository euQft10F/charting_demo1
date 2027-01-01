import { useState } from 'react'

import type { IndexInfo } from '@/lib/api'
import {
  addStrategy,
  MAX_STRATEGIES,
  selectedNames,
  selectedStrategies,
  type IndexSelection,
  type StrategySlots,
} from '@/lib/strategies'
import {
  availableRange,
  DEFAULT_PRESET,
  listedSpan,
  resolveWindow,
  withTypedDates,
  type DateRange,
  type WindowChoice,
} from '@/lib/window'

const DEFAULT_BENCHMARK = 'Alpha Equity'
const DEFAULT_STRATEGIES: StrategySlots = addStrategy(Array(MAX_STRATEGIES).fill(null), 'Gamma Momentum')

/** What a chart card's controls choose: a Benchmark (empty for None), its Strategies and the Window. */
export interface WindowSelection extends IndexSelection {
  window: WindowChoice
  /** A Custom Window's dates as entered; `window` takes them on once they can be used. */
  typed: DateRange
}

/**
 * The Benchmark, Strategies and Window a chart card shows, which its controls only ever set to a
 * valid selection: the selection and its setter, and from it the Benchmark, the Strategies (and their
 * names) in slot order, and the Window resolved to concrete dates of the history `indices` gives them.
 */
export function useWindowSelection(indices: IndexInfo[]) {
  const [selection, setState] = useState<WindowSelection>(() => ({
    benchmark: DEFAULT_BENCHMARK,
    strategies: DEFAULT_STRATEGIES,
    window: { preset: DEFAULT_PRESET, start: '', end: '' },
    typed: { start: '', end: '' },
  }))
  /** Sets the selection, its Window taking on the typed dates if the selected Indices allow them. */
  const setSelection = (next: WindowSelection) => {
    const available = availableRange(indices, selectedNames(next))
    setState({ ...next, window: withTypedDates(next.window, next.typed, available) })
  }
  const strategies = selectedStrategies(selection.strategies)
  const strategyNames = strategies.map((s) => s.name)
  const range = resolveWindow(selection.window, listedSpan(indices, selectedNames(selection)))
  return { selection, setSelection, benchmark: selection.benchmark, strategies, strategyNames, range }
}
