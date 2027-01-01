import type { Series } from '@/lib/api'

const WINDOW_PRESETS = ['1W', '1M', '3M', '1Y', '5Y', 'Max'] as const
type WindowPreset = (typeof WINDOW_PRESETS)[number]
/** Every choice offered by the Window selector. */
export const WINDOW_CHOICES = [...WINDOW_PRESETS, 'Custom'] as const
export const DEFAULT_PRESET: WindowPreset = '1Y'

/**
 * A Window as chosen: a preset ending at the earliest last date, or Custom, which runs from `start` to `end`
 * (presets ignore both, and both are "" until Custom is first chosen). Dates are ISO `YYYY-MM-DD`.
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

interface Shift {
  days?: number
  months?: number
}

/** The Lookback of each preset, counted back from the Window's end; Max is all the Shared Days. */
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

/** The first and last dates an Index has a Level. */
export interface IndexDates extends DateRange {
  name: string
}

/**
 * The latest start and the earliest end among the named Indices, so the end comes before the start
 * when one of them ends before another starts. A name that isn't listed, such as "" for no Benchmark, doesn't count; with
 * none listed, every Index does.
 */
export function listedSpan(indices: IndexDates[], names: string[]): DateRange {
  const wanted = new Set(names)
  const named = indices.filter((i) => wanted.has(i.name))
  const counted = named.length > 0 ? named : indices
  return {
    start: counted.map((i) => i.start).reduce((latest, date) => (date > latest ? date : latest)),
    end: counted.map((i) => i.end).reduce((earliest, date) => (date < earliest ? date : earliest)),
  }
}

/** The history a selection can chart, latest start to earliest end; null when it is empty. */
export function availableRange(indices: IndexDates[], names: string[]): DateRange | null {
  const span = listedSpan(indices, names)
  return span.start <= span.end ? span : null
}

/**
 * Resolve a Window to concrete start/end dates. `available` is the selection's `listedSpan`; where
 * that is empty, presets give an end before the start, for which the backend finds no Levels.
 */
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

/**
 * The Levels in the Window of the Indices they are of. While a newly selected Index loads, those are
 * still the previous selection's, so its Window is what they are cut to.
 */
export function cutToWindow(levels: IndexLevels, choice: WindowChoice, indices: IndexDates[]): IndexLevels {
  const names = [levels.benchmark.name, ...levels.strategies.map((s) => s.name)]
  return sliceLevels(levels, resolveWindow(choice, listedSpan(indices, names)))
}

/** Why a Custom Window's dates can't be used, by field. */
export type CustomWindowErrors = Partial<Record<keyof DateRange, string>>

/** The first problem with each of a Custom Window's dates; empty when they can be used. */
export function customWindowErrors(range: DateRange, available: DateRange | null): CustomWindowErrors {
  const errors: CustomWindowErrors = {}
  if (!range.start) errors.start = 'Choose a start date'
  if (!range.end) errors.end = 'Choose an end date'
  if (!range.start || !range.end) return errors
  if (range.start >= range.end) errors.end = 'End must be after start'
  if (available && range.start < available.start) errors.start ??= `History starts ${available.start}`
  if (available && range.end > available.end) errors.end ??= `History ends ${available.end}`
  return errors
}

/** The Window with a Custom Window's `typed` dates taken on if they can be used; otherwise as it was. */
export function withTypedDates(window: WindowChoice, typed: DateRange, available: DateRange | null): WindowChoice {
  const isUsable = window.preset === 'Custom' && Object.keys(customWindowErrors(typed, available)).length === 0
  return isUsable ? { ...window, start: typed.start, end: typed.end } : window
}
