import type { Series } from '@/lib/api'

const WINDOW_PRESETS = ['1W', '1M', '3M', '1Y', '5Y', 'Max'] as const
type WindowPreset = (typeof WINDOW_PRESETS)[number]
/** Every choice offered by the Window selector. */
export const WINDOW_CHOICES = [...WINDOW_PRESETS, 'Custom'] as const
export const DEFAULT_PRESET: WindowPreset = '1Y'

/**
 * A Window as chosen: a preset ending at the latest date, or Custom, which runs from `start` to `end`
 * (presets ignore both). Dates are ISO `YYYY-MM-DD`.
 */
export interface WindowChoice {
  preset: (typeof WINDOW_CHOICES)[number]
  start: string
  end: string
}

export interface DateRange {
  start: string
  end: string
}

/** Levels of the Benchmark and Strategies on shared dates; the Strategies in slot order. */
export interface IndexLevels {
  dates: string[]
  benchmark: Series
  strategies: Series[]
}

/**
 * The Levels a chart shows: the selection's own once every Index has loaded. While a newly selected
 * Index loads, the last complete ones stay on show, though they are of the previous selection; when a
 * request fails there are none, leaving only the error.
 */
export function levelsOnShow(
  selection: { data?: IndexLevels; error: Error | null },
  lastComplete: IndexLevels | undefined,
): IndexLevels | undefined {
  return selection.data ?? (selection.error ? undefined : lastComplete)
}

interface Shift {
  days?: number
  months?: number
}

/** The Lookback of each preset, counted back from the latest date; Max is the whole history. */
const LOOKBACK: Record<Exclude<WindowPreset, 'Max'>, Shift> = {
  '1W': { days: -7 },
  '1M': { months: -1 },
  '3M': { months: -3 },
  '1Y': { months: -12 },
  '5Y': { months: -60 },
}

/** Shift an ISO date; month shifts clamp to the end of the target month (Mar 31 − 1M = Feb 28/29). */
function shift(iso: string, { days = 0, months = 0 }: Shift): string {
  const d = new Date(`${iso}T00:00:00Z`)
  const targetMonth = d.getUTCMonth() + months
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), targetMonth + 1, 0)).getUTCDate()
  const result = new Date(
    Date.UTC(d.getUTCFullYear(), targetMonth, Math.min(d.getUTCDate(), lastDay) + days),
  )
  return result.toISOString().slice(0, 10)
}

/** Resolve a Window to concrete start/end dates within the available history. */
export function resolveWindow({ preset, start, end }: WindowChoice, available: DateRange): DateRange {
  if (preset === 'Custom') return { start, end }
  if (preset === 'Max') return { start: available.start, end: available.end }
  const from = shift(available.end, LOOKBACK[preset])
  return { start: from < available.start ? available.start : from, end: available.end }
}

/** Keep only the days of the Levels, which are in date order, that fall inside the date range. */
export function sliceLevels(levels: IndexLevels, range: DateRange): IndexLevels {
  const from = levels.dates.filter((d) => d < range.start).length
  const to = levels.dates.filter((d) => d <= range.end).length
  const slice = (s: Series) => ({ ...s, values: s.values.slice(from, to) })
  return {
    dates: levels.dates.slice(from, to),
    benchmark: slice(levels.benchmark),
    strategies: levels.strategies.map(slice),
  }
}

/** Why a Custom Window's dates can't be used, by field. */
export type CustomWindowErrors = Partial<Record<keyof DateRange, string>>

/** The first problem with each of a Custom Window's dates; empty when they can be used. */
export function customWindowErrors(range: DateRange, available: DateRange): CustomWindowErrors {
  const errors: CustomWindowErrors = {}
  if (!range.start) errors.start = 'Choose a start date'
  if (!range.end) errors.end = 'Choose an end date'
  if (!range.start || !range.end) return errors
  if (range.start >= range.end) errors.end = 'End must be after start'
  if (range.start < available.start) errors.start ??= `History starts ${available.start}`
  if (range.end > available.end) errors.end ??= `History ends ${available.end}`
  return errors
}
