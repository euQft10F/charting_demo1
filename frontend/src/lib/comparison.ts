/** Rescale Levels so the first day of the Window is 100 (Rebase). */
export function rebase(levels: number[]): number[] {
  const first = levels[0]
  return levels.map((v) => (v * 100) / first)
}

/**
 * The Cumulative Difference in %: the running sum, from the start of the Window, of the Index's
 * Daily Return minus the Reference's Daily Return. It is 0 on the first day.
 */
export function cumulativeDifference(reference: number[], index: number[]): number[] {
  let sum = 0
  return reference.map((_, i) => {
    if (i > 0) {
      const indexReturn = index[i] / index[i - 1] - 1
      const referenceReturn = reference[i] / reference[i - 1] - 1
      sum += (indexReturn - referenceReturn) * 100
    }
    return sum
  })
}

/** The Cumulative Differences against the Reference; the Reference itself has none (null). */
export interface CumulativeDifferences {
  benchmark: number[] | null
  /** In the order of the Strategies. */
  strategies: (number[] | null)[]
}

/**
 * The Cumulative Difference of the Benchmark and each Strategy against the Reference: the Strategy
 * at index `reference`, or the Benchmark when `reference` is null.
 */
export function cumulativeDifferences(
  benchmark: number[],
  strategies: number[][],
  reference: number | null,
): CumulativeDifferences {
  const against = reference === null ? benchmark : strategies[reference]
  return {
    benchmark: reference === null ? null : cumulativeDifference(against, benchmark),
    strategies: strategies.map((s, i) => (i === reference ? null : cumulativeDifference(against, s))),
  }
}

/**
 * The position, among the Strategies on show, of the one chosen as the Reference; null (the Benchmark)
 * when none is chosen, or while the chosen one is not on show because its Levels are still loading.
 */
export function referencePosition(onShow: { name: string }[], chosen: string | null): number | null {
  const position = onShow.findIndex((s) => s.name === chosen)
  return position === -1 ? null : position
}
