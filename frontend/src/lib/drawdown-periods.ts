import type { DrawdownPeriod, DrawdownPeriodsResponse } from '@/lib/api'

const NO_PERIODS: DrawdownPeriod[] = []

/**
 * The Drawdown Periods to shade over the Levels on show: none before they arrive, nor while the Levels
 * on show are still another Benchmark's than the `benchmark` the Periods were asked for.
 */
export function periodsToShade(
  response: DrawdownPeriodsResponse | undefined,
  benchmark: string,
  shownBenchmark: string | undefined,
): DrawdownPeriod[] {
  if (benchmark !== shownBenchmark) return NO_PERIODS
  return response?.periods ?? NO_PERIODS
}
