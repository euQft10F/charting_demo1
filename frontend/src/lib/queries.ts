import {
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query'

import {
  deleteIndex,
  fetchDrawdownPerformance,
  fetchDrawdownPeriods,
  fetchDrawdowns,
  fetchIndices,
  fetchLevels,
  fetchPerformanceBuckets,
  UnknownIndexError,
  uploadIndices,
  type IndexInfo,
  type LevelsResponse,
  type PerformanceBucketsRequest,
} from '@/lib/api'
import { rebase } from '@/lib/comparison'
import { withSlots, type SlottedStrategy } from '@/lib/strategies'
import { cutToWindow, type DateRange, type IndexLevels, type WindowChoice } from '@/lib/window'

/**
 * A chart's query key: its kind, the names of the Indices its data is of and their revisions in
 * `indices`, the list of them, then the rest. An upload replaced under its name has a new revision, so
 * its data is asked for afresh, and what was cached of the old is left to expire.
 */
function chartKey<T extends unknown[]>(kind: string, names: string[], indices: IndexInfo[], ...rest: T) {
  const revisions = names.map((name) => indices.find((i) => i.name === name)?.revision ?? null)
  return [kind, names, revisions, ...rest] as const
}

/**
 * The previous request's data, to show while the new one loads. None when an upload it is of has since
 * been replaced, going by `indices`, the list of them.
 */
function previousUnlessReplaced(indices: IndexInfo[]) {
  return <T>(previous: T | undefined, query?: { queryKey: QueryKey }) => {
    if (!query) return previous
    // Only chart queries use this, and `chartKey` makes all their keys.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion
    const [, names, revisions] = query.queryKey as ReturnType<typeof chartKey>
    const asked = new Map(names.map((name, i) => [name, revisions[i]]))
    const replaced = indices.some(({ name, revision }) => asked.has(name) && asked.get(name) !== revision)
    return replaced ? undefined : previous
  }
}

/**
 * The app's query client. Nothing is refetched once loaded: the data of an Index at one revision
 * doesn't change. Uploading and deleting change the list of Indices, which then is reloaded. It is
 * reloaded too when a chart finds that an Index is unknown, as after a restart of the backend.
 */
export function createQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof UnknownIndexError) void reloadIndices(client)
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: Infinity,
        // Asking again for an unknown Index gets the same answer.
        retry: (failures, error) => failures < 1 && !(error instanceof UnknownIndexError),
      },
    },
  })
  return client
}

/** Performance Bucket means for a Benchmark, its Strategies and a resolved Window; computed by the backend. */
export function usePerformanceBuckets(request: PerformanceBucketsRequest, indices: IndexInfo[]) {
  return useQuery({
    queryKey: chartKey('performance-buckets', [request.benchmark, ...request.strategies], indices, request),
    queryFn: ({ signal }) => fetchPerformanceBuckets(request, signal),
    placeholderData: previousUnlessReplaced(indices),
  })
}

/** The list of Indices. */
export const indicesQuery = queryOptions({
  queryKey: ['indices'],
  queryFn: ({ signal }) => fetchIndices(signal),
})

export function useIndices() {
  return useQuery(indicesQuery)
}

function reloadIndices(client: QueryClient) {
  return client.invalidateQueries({ queryKey: indicesQuery.queryKey })
}

/** Makes on the cached list a change the backend has made to its own, so that it holds even if reloading fails. */
async function changeList(client: QueryClient, change: (indices: IndexInfo[]) => IndexInfo[]) {
  // A reload already under way may have been answered before the change.
  await client.cancelQueries({ queryKey: indicesQuery.queryKey })
  client.setQueryData(indicesQuery.queryKey, (list) => list && { indices: change(list.indices) })
}

/** Puts the entries of newly stored uploads on the cached list. */
export function listUploaded(client: QueryClient, added: IndexInfo[]) {
  const names = new Set(added.map((i) => i.name))
  return changeList(client, (indices) => [...indices.filter((i) => !names.has(i.name)), ...added])
}

/** Takes a deleted upload off the cached list. */
export function unlistDeleted(client: QueryClient, name: string) {
  return changeList(client, (indices) => indices.filter((i) => i.name !== name))
}

/** Uploads Indices; the list of Indices is reloaded whether the backend takes them or not. */
export function useUploadIndices() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: uploadIndices,
    // Fail at once without a connection, rather than wait for one.
    networkMode: 'always',
    // The new Indices are on offer everywhere by the time the upload counts as done.
    onSuccess: async ({ indices }) => {
      await listUploaded(queryClient, indices)
      await reloadIndices(queryClient)
    },
    // A name may have been rejected as taken elsewhere, such as in another tab. Not awaited, so that
    // the failure shows at once.
    onError: () => void reloadIndices(queryClient),
  })
}

/** Deletes an upload; the list of Indices is reloaded whether or not that succeeds. */
export function useDeleteIndex() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: deleteIndex,
    networkMode: 'always',
    // The Index is off the list by the time the deletion counts as done.
    onSuccess: async (_, name) => {
      await unlistDeleted(queryClient, name)
      await reloadIndices(queryClient)
    },
    // It may be gone already, which the list should show.
    onError: () => void reloadIndices(queryClient),
  })
}

/** The Levels response as the charts take it: the Benchmark's series apart from the Strategies'. */
function toIndexLevels({ dates, series: [benchmark, ...strategies] }: LevelsResponse): IndexLevels {
  return { dates, benchmark, strategies }
}

/** The Levels of the named Indices, the Benchmark first; `indices` is the list of Indices. */
export function levelsQuery(names: string[], indices: IndexInfo[]) {
  return queryOptions({
    queryKey: chartKey('levels', names, indices),
    queryFn: ({ signal }) => fetchLevels(names, signal),
    placeholderData: previousUnlessReplaced(indices),
  })
}

/**
 * The Levels of the Benchmark and Strategies on all their Shared Days; Windows are sliced in the
 * browser. While a newly selected Index loads, `data` is still the previous selection's
 * (`isPlaceholderData`).
 */
function useLevels(benchmark: string, strategies: string[], indices: IndexInfo[]) {
  return useQuery({
    ...levelsQuery([benchmark, ...strategies], indices),
    select: toIndexLevels,
  })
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
  window: WindowChoice,
  indices: IndexInfo[],
  rebased: boolean,
) {
  const levels = useLevels(benchmark, strategies.map((s) => s.name), indices)
  // The React Compiler memoises both on their inputs, so `sliced` (and its `dates`) keeps its
  // identity across Rebase toggles and the charts don't refit.
  const cut = levels.data && cutToWindow(levels.data, window, indices)
  const sliced = cut && { ...cut, strategies: withSlots(strategies, cut.strategies) }
  const level = rebased ? rebase : (values: number[]) => values
  const shown = sliced && {
    benchmark: level(sliced.benchmark.values),
    strategies: sliced.strategies.map((s) => ({ ...s, values: level(s.values) })),
  }
  return { levels, sliced, shown }
}

/** Drawdowns of the Benchmark and Strategies over a Window; the backend calculates them. */
export function useDrawdowns(benchmark: string, strategies: string[], range: DateRange, indices: IndexInfo[]) {
  return useQuery({
    queryKey: chartKey('drawdowns', [benchmark, ...strategies], indices, range.start, range.end),
    queryFn: ({ signal }) => fetchDrawdowns(benchmark, strategies, range, signal),
    placeholderData: previousUnlessReplaced(indices),
  })
}

/**
 * The Benchmark's `n` deepest Drawdown Periods over a Window of the days it shares with the
 * Strategies; the backend calculates them. The previous request's are not kept while the new ones
 * load, as their bands would sit in the wrong place.
 */
export function useDrawdownPeriods(
  benchmark: string,
  strategies: string[],
  range: DateRange,
  n: number,
  indices: IndexInfo[],
) {
  return useQuery({
    queryKey: chartKey('drawdown-periods', [benchmark, ...strategies], indices, range.start, range.end, n),
    queryFn: ({ signal }) => fetchDrawdownPeriods(benchmark, strategies, range, n, signal),
  })
}

/** Benchmark and Strategy returns over the Benchmark's `n` deepest Drawdown Periods; the backend calculates them. */
export function useDrawdownPerformance(
  benchmark: string,
  strategies: string[],
  range: DateRange,
  n: number,
  indices: IndexInfo[],
) {
  return useQuery({
    queryKey: chartKey('drawdown-performance', [benchmark, ...strategies], indices, range.start, range.end, n),
    queryFn: ({ signal }) => fetchDrawdownPerformance(benchmark, strategies, range, n, signal),
    placeholderData: previousUnlessReplaced(indices),
  })
}
