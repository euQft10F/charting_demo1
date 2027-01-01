import type { DrawdownPeriod, DrawdownPeriodsResponse } from '@/lib/api'

const NO_PERIODS: DrawdownPeriod[] = []

/**
 * The Drawdown Periods to shade over the Levels on show: none before they arrive, nor while the Levels
 * on show are still a previous selection's, whose days and Benchmark the Periods don't belong to.
 */
export function periodsToShade(
  response: DrawdownPeriodsResponse | undefined,
  isPreviousSelection: boolean,
): DrawdownPeriod[] {
  if (isPreviousSelection) return NO_PERIODS
  return response?.periods ?? NO_PERIODS
}
