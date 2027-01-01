import { z } from 'zod'

import type { UploadedIndex } from '@/lib/upload-draft'
import type { DateRange } from '@/lib/window'

// Mirrors the backend Pydantic models.

const indexInfoSchema = z.object({
  name: z.string(),
  /** The first and last dates the Index has a Level. */
  start: z.iso.date(),
  end: z.iso.date(),
  /** False for a built-in Index. */
  uploaded: z.boolean(),
  /** Changes when the name comes to stand for other data; null for a built-in Index. */
  revision: z.string().nullable(),
})
export type IndexInfo = z.infer<typeof indexInfoSchema>

export const indicesResponseSchema = z.object({
  indices: z.array(indexInfoSchema),
})
export type IndicesResponse = z.infer<typeof indicesResponseSchema>

export const seriesSchema = z.object({
  name: z.string(),
  values: z.array(z.number()),
})
export type Series = z.infer<typeof seriesSchema>

export const levelsResponseSchema = z.object({
  dates: z.array(z.iso.date()),
  series: z.array(seriesSchema),
})
export type LevelsResponse = z.infer<typeof levelsResponseSchema>

/** Why there is nothing worth drawing: no Shared Days, or fewer than two of them in the Window. */
const emptyReasonSchema = z.enum(['no_shared_days', 'too_few_days']).nullable()
export type EmptyReason = z.infer<typeof emptyReasonSchema>

/** Bar-chart data: `series[i].values[j]` belongs to `categories[j]`. Empty when there is too little data. */
export const barsResponseSchema = z.object({
  categories: z.array(z.string()),
  series: z.array(seriesSchema),
  /** A longer name for each category, shown on hover; the categories themselves when absent. */
  tooltip_titles: z.array(z.string()).nullish(),
  empty_reason: emptyReasonSchema,
})
export type BarsResponse = z.infer<typeof barsResponseSchema>

/** The Return Frequencies offered, as the backend expects them (keep in step with `Frequency` in backend/app/buckets.py). */
export const RETURN_FREQUENCIES = ['daily', 'weekly', 'monthly'] as const
export type ReturnFrequency = (typeof RETURN_FREQUENCIES)[number]

export interface PerformanceBucketsRequest extends DateRange {
  benchmark: string
  /** 1 to 5; the response has one series per Strategy, after the Benchmark's, in this order. */
  strategies: string[]
  /** Whether the ranked and averaged returns are Daily, Weekly or Monthly Returns. */
  frequency: ReturnFrequency
}

export const drawdownsResponseSchema = z.object({
  dates: z.array(z.iso.date()),
  /** Null when no Benchmark was asked for. */
  benchmark: seriesSchema.nullable(),
  /** One per Strategy, in request order. */
  strategies: z.array(seriesSchema),
  empty_reason: emptyReasonSchema,
})
export type DrawdownsResponse = z.infer<typeof drawdownsResponseSchema>

export const drawdownPeriodsResponseSchema = z.object({
  /** Peak to trough of each deep Drawdown Episode, in chronological order. */
  periods: z.array(z.object({ start: z.iso.date(), end: z.iso.date() })),
})
export type DrawdownPeriodsResponse = z.infer<typeof drawdownPeriodsResponseSchema>
export type DrawdownPeriod = DrawdownPeriodsResponse['periods'][number]

const UNREACHABLE = 'Could not reach the backend. Check your connection and try again.'

/** The backend has no Index of a name asked for, so the list of Indices here is out of date. */
export class UnknownIndexError extends Error {}

/** `fetch`, saying in words when there is no answer at all; a cancelled request stays cancelled. */
function request(path: string, init: RequestInit): Promise<Response> {
  return fetch(path, init).catch((error: unknown) => {
    if (init.signal?.aborted === true) throw error
    throw new Error(UNREACHABLE)
  })
}

/** The response, or an error saying why the backend refused. */
async function accepted(res: Response): Promise<Response> {
  if (res.ok) return res
  const detail = await res.json().then((b: { detail?: unknown }) => b.detail, () => null)
  // The backend answers 404 only for a name that it can't chart, or can't delete.
  if (typeof detail === 'string') throw new (res.status === 404 ? UnknownIndexError : Error)(detail)
  // A proxy in front of the backend, such as the dev server's, answers for it when it is down.
  throw new Error([502, 503, 504].includes(res.status) ? UNREACHABLE : `Request failed (${res.status})`)
}

/** The response's body, or an error saying why the backend refused. */
async function readJson<T>(res: Response, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await (await accepted(res)).json())
}

async function getJson<T>(path: string, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> {
  return readJson(await request(path, { signal }), schema)
}

/** Query parameters: `query`'s, and a repeated `strategy` for each of the `strategies`. */
function paramsWithStrategies(query: Record<string, string>, strategies: string[]) {
  const params = new URLSearchParams(query)
  for (const s of strategies) params.append('strategy', s)
  return params
}

export function fetchIndices(signal: AbortSignal): Promise<IndicesResponse> {
  return getJson('/api/indices', indicesResponseSchema, signal)
}

/** Stores the Indices, all or none; their roles stay in the browser. Gives the new entries. */
export async function uploadIndices(indices: UploadedIndex[]): Promise<IndicesResponse> {
  const body = {
    indices: indices.map(({ name, levels }) => ({
      name,
      dates: levels.map((l) => l.date),
      values: levels.map((l) => l.value),
    })),
  }
  const res = await request('/api/indices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return readJson(res, indicesResponseSchema)
}

/** Deletes one of the uploaded Indices. */
export async function deleteIndex(name: string): Promise<void> {
  // A query parameter, as the name may hold a `/`.
  await accepted(await request(`/api/indices?${new URLSearchParams({ name })}`, { method: 'DELETE' }))
}

export function fetchLevels(names: string[], signal: AbortSignal): Promise<LevelsResponse> {
  const params = new URLSearchParams(names.map((n) => ['names', n]))
  return getJson(`/api/levels?${params}`, levelsResponseSchema, signal)
}

export function fetchPerformanceBuckets(
  { strategies, ...rest }: PerformanceBucketsRequest,
  signal: AbortSignal,
): Promise<BarsResponse> {
  const params = paramsWithStrategies(rest, strategies)
  return getJson(`/api/performance-buckets?${params}`, barsResponseSchema, signal)
}

/** Drawdowns over a range; an empty `benchmark` leaves the Benchmark out. */
export function fetchDrawdowns(
  benchmark: string,
  strategies: string[],
  range: DateRange,
  signal: AbortSignal,
): Promise<DrawdownsResponse> {
  const params = paramsWithStrategies({ ...range }, strategies)
  if (benchmark) params.set('benchmark', benchmark)
  return getJson(`/api/drawdowns?${params}`, drawdownsResponseSchema, signal)
}

/** The Benchmark's `n` deepest Drawdown Periods over a range of the days it shares with the Strategies. */
export function fetchDrawdownPeriods(
  benchmark: string,
  strategies: string[],
  range: DateRange,
  n: number,
  signal: AbortSignal,
): Promise<DrawdownPeriodsResponse> {
  const params = paramsWithStrategies({ benchmark, ...range, n: String(n) }, strategies)
  return getJson(`/api/drawdown-periods?${params}`, drawdownPeriodsResponseSchema, signal)
}

/**
 * Benchmark and Strategy returns over the Benchmark's `n` deepest Drawdown Periods; one category per
 * period, one series per Index: the Benchmark, then the Strategies in request order.
 */
export function fetchDrawdownPerformance(
  benchmark: string,
  strategies: string[],
  range: DateRange,
  n: number,
  signal: AbortSignal,
): Promise<BarsResponse> {
  const params = paramsWithStrategies({ benchmark, ...range, n: String(n) }, strategies)
  return getJson(`/api/drawdown-performance?${params}`, barsResponseSchema, signal)
}
