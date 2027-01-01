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

/** The names of a selection's Indices: the Benchmark ("" for None), then the Strategies in slot order. */
export function selectedNames({ benchmark, strategies }: IndexSelection): string[] {
  return [benchmark, ...selectedStrategies(strategies).map((s) => s.name)]
}

/** A Strategy's values (Levels, Drawdown, returns, ...), drawn in its slot colour. */
export type StrategyValues = SlottedStrategy & { values: number[] }

/** The selected Strategies in slot order. */
export function selectedStrategies(slots: StrategySlots): SlottedStrategy[] {
  return slots.flatMap((name, slot) => (name === null ? [] : [{ name, slot }]))
}

/**
 * Pairs the selected Strategies with the Strategy series on show by name, in slot order, each with its
 * slot. While a new selection loads, the previous series stay on show, so the two can differ: a series
 * no longer selected is dropped, and a selected Strategy without a series is left out.
 */
export function withSlots<T extends { name: string }>(
  strategies: SlottedStrategy[],
  series: T[],
): (T & { slot: number })[] {
  const byName = new Map(series.map((item) => [item.name, item]))
  return strategies.flatMap(({ name, slot }) => {
    const item = byName.get(name)
    return item ? [{ ...item, slot }] : []
  })
}

/** A Benchmark and the Strategies compared against it. */
export interface IndexSelection {
  benchmark: string
  strategies: StrategySlots
}

/**
 * Makes `benchmark` the Benchmark. If it was a Strategy, it leaves the Strategies; if it was the only
 * one, the old Benchmark takes its place, in slot 1. Gives null when the old Benchmark was None, as no
 * Strategy would be left.
 */
export function chooseBenchmark(selection: IndexSelection, benchmark: string): IndexSelection | null {
  const strategies = removeStrategy(selection.strategies, benchmark)
  const emptied = selection.strategies.includes(benchmark) && strategies.every((s) => s === null)
  if (!emptied) return { benchmark, strategies }
  if (!selection.benchmark) return null
  return { benchmark, strategies: addStrategy(strategies, selection.benchmark) }
}
