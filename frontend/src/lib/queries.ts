import {
  keepPreviousData,
  QueryCache,
  QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryFilters,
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
  type IndicesResponse,
  type LevelsResponse,
  type PerformanceBucketsRequest,
} from '@/lib/api'
import { rebase } from '@/lib/comparison'
import { withSlots, type SlottedStrategy } from '@/lib/strategies'
import { cutToWindow, type DateRange, type IndexLevels, type WindowChoice } from '@/lib/window'

/** A chart's query key: its kind, then the names of the Indices its data is of, then the rest. */
const chartKey = <T extends unknown[]>(kind: string, names: string[], ...rest: T) => [kind, names, ...rest] as const

/** The chart data that holds any of the named Indices. */
function chartDataOf(names: string[]): QueryFilters {
  return {
    predicate: ({ queryKey: [, held] }) => Array.isArray(held) && held.some((name) => names.includes(name)),
  }
}

/**
 * The app's query client. Nothing is refetched once loaded: the data doesn't change, except that
 * uploading and deleting change the list of Indices, which then is reloaded. It is reloaded too when a
 * chart finds that an Index is unknown, as after a restart of the backend.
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
export function usePerformanceBuckets(request: PerformanceBucketsRequest) {
  return useQuery({
    queryKey: chartKey('performance-buckets', [request.benchmark, ...request.strategies], request),
    queryFn: ({ signal }) => fetchPerformanceBuckets(request, signal),
    placeholderData: keepPreviousData,
  })
}

/**
 * Drops chart data that may no longer hold now that the list is `next`: all of an Index that has left
 * it, and that of every upload, whose name may have been given other data since, from another tab or
 * after a restart of the backend. Data of an upload on show is fetched afresh behind it.
 */
function dropOutdated(client: QueryClient, previous: IndicesResponse | undefined, next: IndicesResponse) {
  const listed = new Set(next.indices.map((i) => i.name))
  const gone = previous?.indices.map((i) => i.name).filter((name) => !listed.has(name)) ?? []
  client.removeQueries(chartDataOf(gone))
  const uploads = chartDataOf(next.indices.filter((i) => i.uploaded).map((i) => i.name))
  client.removeQueries({ ...uploads, type: 'inactive' })
  void client.invalidateQueries({ ...uploads, type: 'active' })
}

/** The list of Indices. */
export const indicesQuery = queryOptions({
  queryKey: ['indices'],
  queryFn: async ({ signal, client, queryKey }) => {
    const previous = client.getQueryData<IndicesResponse>(queryKey)
    const next = await fetchIndices(signal)
    dropOutdated(client, previous, next)
    return next
  },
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

/** Takes a deleted upload off the cached list and drops its chart data. */
export async function unlistDeleted(client: QueryClient, name: string) {
  await changeList(client, (indices) => indices.filter((i) => i.name !== name))
  client.removeQueries(chartDataOf([name]))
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

/** The Levels of the named Indices, the Benchmark first. */
export function levelsQuery(names: string[]) {
  return queryOptions({ queryKey: chartKey('levels', names), queryFn: ({ signal }) => fetchLevels(names, signal) })
}

/**
 * The Levels of the Benchmark and Strategies on all their Shared Days; Windows are sliced in the
 * browser. While a newly selected Index loads, `data` is still the previous selection's
 * (`isPlaceholderData`).
 */
function useLevels(benchmark: string, strategies: string[]) {
  return useQuery({
    ...levelsQuery([benchmark, ...strategies]),
    select: toIndexLevels,
    placeholderData: keepPreviousData,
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
  const levels = useLevels(benchmark, strategies.map((s) => s.name))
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
export function useDrawdowns(benchmark: string, strategies: string[], range: DateRange) {
  return useQuery({
    queryKey: chartKey('drawdowns', [benchmark, ...strategies], range.start, range.end),
    queryFn: ({ signal }) => fetchDrawdowns(benchmark, strategies, range, signal),
    placeholderData: keepPreviousData,
  })
}

/**
 * The Benchmark's `n` deepest Drawdown Periods over a Window of the days it shares with the
 * Strategies; the backend calculates them. The previous request's are not kept while the new ones
 * load, as their bands would sit in the wrong place.
 */
export function useDrawdownPeriods(benchmark: string, strategies: string[], range: DateRange, n: number) {
  return useQuery({
    queryKey: chartKey('drawdown-periods', [benchmark, ...strategies], range.start, range.end, n),
    queryFn: ({ signal }) => fetchDrawdownPeriods(benchmark, strategies, range, n, signal),
  })
}

/** Benchmark and Strategy returns over the Benchmark's `n` deepest Drawdown Periods; the backend calculates them. */
export function useDrawdownPerformance(benchmark: string, strategies: string[], range: DateRange, n: number) {
  return useQuery({
    queryKey: chartKey('drawdown-performance', [benchmark, ...strategies], range.start, range.end, n),
    queryFn: ({ signal }) => fetchDrawdownPerformance(benchmark, strategies, range, n, signal),
    placeholderData: keepPreviousData,
  })
}
