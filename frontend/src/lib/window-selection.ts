import { useState } from 'react'

import type { IndexInfo } from '@/lib/api'
import type { UploadedIndex } from '@/lib/upload-draft'
import {
  addStrategy,
  chooseBenchmark,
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

/** The Indices of one upload, each with the role chosen for it. */
export type UploadRoles = Pick<UploadedIndex, 'name' | 'role'>[]

/**
 * The selection with an upload's Indices in their roles. Without an uploaded Benchmark it keeps its
 * own; without uploaded Strategies it keeps those too, by the usual rule if the new Benchmark was one of
 * them. A Window preset stays and a Custom Window returns to the default preset.
 */
export function applyUpload(selection: WindowSelection, upload: UploadRoles): WindowSelection {
  const benchmark = upload.find((i) => i.role === 'benchmark')?.name
  const chosen = benchmark ?? selection.benchmark
  const strategies = upload.filter((i) => i.role === 'strategy' && i.name !== chosen).map((i) => i.name)
  let roles: IndexSelection = selection
  if (strategies.length) {
    // One already selected stays in its slot, and so keeps its colour.
    const kept = selection.strategies.map((s) => (s !== null && strategies.includes(s) ? s : null))
    roles = { benchmark: chosen, strategies: strategies.reduce(addStrategy, kept) }
  } else if (benchmark !== undefined) {
    // Refused when it would leave a selection with no Benchmark without a Strategy.
    roles = chooseBenchmark(selection, benchmark) ?? selection
  }
  const { window } = selection
  return {
    ...selection,
    benchmark: roles.benchmark,
    strategies: roles.strategies,
    window: window.preset === 'Custom' ? { ...window, preset: DEFAULT_PRESET } : window,
  }
}

/**
 * The Benchmark, Strategies and Window a chart card shows, which its controls only ever set to a
 * valid selection: the selection and its setter, and from it the Benchmark, the Strategies (and their
 * names) in slot order, and the Window resolved to concrete dates of the history `indices` gives them.
 */
export function useWindowSelection(indices: IndexInfo[], shownUpload: UploadRoles | null) {
  const [selection, setState] = useState<WindowSelection>(() => ({
    benchmark: DEFAULT_BENCHMARK,
    strategies: DEFAULT_STRATEGIES,
    window: { preset: DEFAULT_PRESET, start: '', end: '' },
    typed: { start: '', end: '' },
  }))
  // The upload last applied, by identity: showing it again makes a new one.
  const [applied, setApplied] = useState(shownUpload)
  if (shownUpload !== applied) {
    setApplied(shownUpload)
    if (shownUpload) setState((current) => applyUpload(current, shownUpload))
  }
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
