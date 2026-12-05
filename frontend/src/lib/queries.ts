import { keepPreviousData, useQueries, useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import {
  fetchDrawdownPerformance,
  fetchDrawdownPeriods,
  fetchDrawdowns,
  fetchIndices,
  fetchLevels,
  fetchPerformanceBuckets,
  type LevelsResponse,
  type PerformanceBucketsRequest,
} from '@/lib/api'
import { rebase } from '@/lib/comparison'
import { withSlots, type SlottedStrategy } from '@/lib/strategies'
import { levelsOnShow, sliceLevels, type DateRange, type IndexLevels } from '@/lib/window'

/** Performance Bucket means for a Benchmark, its Strategies and a resolved Window; computed by the backend. */
export function usePerformanceBuckets(request: PerformanceBucketsRequest) {
  return useQuery({
    queryKey: ['performance-buckets', request],
    queryFn: ({ signal }) => fetchPerformanceBuckets(request, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}

export function useIndices() {
  return useQuery({ queryKey: ['indices'], queryFn: ({ signal }) => fetchIndices(signal), staleTime: Infinity })
}

type LevelsResult = { data?: LevelsResponse; isFetching: boolean; error: Error | null }

function combineLevels(results: LevelsResult[]) {
  const [benchmark, ...strategies] = results
  return {
    data: results.every((r) => r.data)
      ? {
          dates: benchmark.data!.dates,
          benchmark: benchmark.data!.series[0],
          strategies: strategies.map((r) => r.data!.series[0]),
        }
      : undefined,
    isFetching: results.some((r) => r.isFetching),
    error: results.find((r) => r.error)?.error ?? null,
  } satisfies { data?: IndexLevels; isFetching: boolean; error: Error | null }
}

/**
 * Full Level history of the Benchmark and Strategies; Windows are sliced in the browser. Each Index
 * is cached on its own, so adding, removing or swapping one doesn't refetch the others. While a newly
 * selected Index loads, `data` is still the previous selection's (see `levelsOnShow`).
 */
export function useLevels(benchmark: string, strategies: string[]) {
  const levels = useQueries({
    queries: [benchmark, ...strategies].map((name) => ({
      queryKey: ['levels', name],
      queryFn: ({ signal }) => fetchLevels([name], signal),
      staleTime: Infinity,
    })),
    combine: combineLevels,
  })
  // A newly selected Index's query has no previous data for `placeholderData` to keep, so the last
  // complete Levels are retained here. `useQueries` keeps `levels.data` the same object between
  // renders, so this settles at once.
  const [lastComplete, setLastComplete] = useState(levels.data)
  if (levels.data && levels.data !== lastComplete) setLastComplete(levels.data)
  return { ...levels, data: levelsOnShow(levels, lastComplete) }
}

/**
 * The Levels on show for the Benchmark and Strategies, cut to the Window (`sliced`), plus the same
 * Levels `shown` on the chart: rebased to 100 or raw. Toggling Rebase only recomputes `shown`.
 *
 * Both list the Strategies in slot order, each with its slot. They are paired with the selection by
 * name, as the Levels on show are the previous selection's while a newly selected Index loads.
 */
export function useWindowLevels(
  benchmark: string,
  strategies: SlottedStrategy[],
  range: DateRange,
  rebased: boolean,
) {
  const levels = useLevels(benchmark, strategies.map((s) => s.name))
  // The React Compiler memoises both on their inputs, so `sliced` (and its `dates`) keeps its
  // identity across Rebase toggles and the charts don't refit.
  const cut = levels.data && sliceLevels(levels.data, range)
  const sliced = cut && { ...cut, strategies: withSlots(strategies, cut.strategies) }
  const level = rebased ? rebase : (values: number[]) => values
  const shown = sliced && {
    benchmark: level(sliced.benchmark.values),
    strategies: sliced.strategies.map((s) => ({ ...s, values: level(s.values) })),
  }
  return { levels, sliced, shown }
}

/** Drawdowns of the Benchmark and Strategies over a Window; the backend calculates them. */
export function useDrawdowns(benchmark: string, strategies: string[], range: DateRange) {
  return useQuery({
    queryKey: ['drawdowns', benchmark, strategies, range.start, range.end],
    queryFn: ({ signal }) => fetchDrawdowns(benchmark, strategies, range, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}

/** The Benchmark's `n` deepest Drawdown Periods over a Window; the backend calculates them. */
export function useDrawdownPeriods(benchmark: string, range: DateRange, n: number) {
  return useQuery({
    queryKey: ['drawdown-periods', benchmark, range.start, range.end, n],
    queryFn: ({ signal }) => fetchDrawdownPeriods(benchmark, range, n, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}

/** Benchmark and Strategy returns over the Benchmark's `n` deepest Drawdown Periods; the backend calculates them. */
export function useDrawdownPerformance(benchmark: string, strategies: string[], range: DateRange, n: number) {
  return useQuery({
    queryKey: ['drawdown-performance', benchmark, strategies, range.start, range.end, n],
    queryFn: ({ signal }) => fetchDrawdownPerformance(benchmark, strategies, range, n, signal),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
}
