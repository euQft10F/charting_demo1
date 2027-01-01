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
import { DEFAULT_PRESET, listedSpan, resolveWindow, type WindowChoice } from '@/lib/window'

const DEFAULT_BENCHMARK = 'Alpha Equity'
const DEFAULT_STRATEGIES: StrategySlots = addStrategy(Array(MAX_STRATEGIES).fill(null), 'Gamma Momentum')

/** What a chart card's controls choose: a Benchmark (empty for None), its Strategies and the Window. */
export interface WindowSelection extends IndexSelection {
  window: WindowChoice
}

/**
 * The Benchmark, Strategies and Window a chart card shows, which its controls only ever set to a
 * valid selection: the selection and its setter, and from it the Benchmark, the Strategies (and their
 * names) in slot order, and the Window resolved to concrete dates of the history `indices` gives them.
 */
export function useWindowSelection(indices: IndexInfo[]) {
  const [selection, setSelection] = useState<WindowSelection>(() => ({
    benchmark: DEFAULT_BENCHMARK,
    strategies: DEFAULT_STRATEGIES,
    window: { preset: DEFAULT_PRESET, start: '', end: '' },
  }))
  const strategies = selectedStrategies(selection.strategies)
  const strategyNames = strategies.map((s) => s.name)
  const range = resolveWindow(selection.window, listedSpan(indices, selectedNames(selection)))
  return { selection, setSelection, benchmark: selection.benchmark, strategies, strategyNames, range }
}
