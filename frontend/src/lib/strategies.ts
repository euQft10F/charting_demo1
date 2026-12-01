/** The most Strategies one chart compares against its Benchmark. */
export const MAX_STRATEGIES = 5

/**
 * The selected Strategies by colour slot: index i holds the Strategy in slot i + 1, or null when that
 * slot is free. A Strategy keeps its slot for as long as it stays selected.
 */
export type StrategySlots = (string | null)[]

/** Adds a Strategy in the lowest free slot; does nothing when it is already selected or no slot is free. */
export function addStrategy(slots: StrategySlots, name: string): StrategySlots {
  if (slots.includes(name)) return slots
  const free = slots.indexOf(null)
  return slots.map((s, i) => (i === free ? name : s))
}

/** Removes a Strategy, freeing its slot; the other Strategies keep theirs. */
export function removeStrategy(slots: StrategySlots, name: string): StrategySlots {
  return slots.map((s) => (s === name ? null : s))
}

/** A selected Strategy and its slot, counted from 0, which picks its colour. */
export interface SlottedStrategy {
  name: string
  slot: number
}

/** The selected Strategies in slot order; the first is the one a single-Strategy chart plots. */
export function selectedStrategies(slots: StrategySlots): SlottedStrategy[] {
  return slots.flatMap((name, slot) => (name === null ? [] : [{ name, slot }]))
}

/**
 * Pairs each of a response's Strategy series with the slot of the selected Strategy of that name,
 * dropping any no longer selected: while a new selection loads, the previous response stays on show.
 */
export function withSlots<T extends { name: string }>(
  strategies: SlottedStrategy[],
  series: T[],
): (T & { slot: number })[] {
  const slots = new Map(strategies.map((s) => [s.name, s.slot]))
  return series.flatMap((item) => {
    const slot = slots.get(item.name)
    return slot === undefined ? [] : [{ ...item, slot }]
  })
}

/** A Benchmark and the Strategies compared against it. */
export interface IndexSelection {
  benchmark: string
  strategies: StrategySlots
}

/**
 * Makes `benchmark` the Benchmark. If it was a Strategy, it leaves the Strategies; if it was the only
 * one, the old Benchmark (unless None) takes its place, in slot 1.
 */
export function chooseBenchmark(selection: IndexSelection, benchmark: string): IndexSelection {
  const strategies = removeStrategy(selection.strategies, benchmark)
  const emptied = selection.strategies.includes(benchmark) && strategies.every((s) => s === null)
  if (!emptied || !selection.benchmark) return { benchmark, strategies }
  return { benchmark, strategies: addStrategy(strategies, selection.benchmark) }
}
