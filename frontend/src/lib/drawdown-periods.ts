import type { DrawdownPeriod, DrawdownPeriodsResponse } from '@/lib/api'

const NO_PERIODS: DrawdownPeriod[] = []

/**
 * The Drawdown Periods to shade over the Levels on show: none while the previous request's response
 * stands in for the new one (the previous Window's bands would sit in the wrong place), nor while the
 * Levels on show are still another Benchmark's than the `benchmark` the Periods were asked for.
 */
export function periodsToShade(
  periods: { data?: DrawdownPeriodsResponse; isPlaceholderData: boolean },
  benchmark: string,
  shownBenchmark: string | undefined,
): DrawdownPeriod[] {
  if (periods.isPlaceholderData || benchmark !== shownBenchmark) return NO_PERIODS
  return periods.data?.periods ?? NO_PERIODS
}
