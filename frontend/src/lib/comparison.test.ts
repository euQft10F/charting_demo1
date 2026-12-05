import { describe, expect, it } from 'vitest'

import { cumulativeDifference, cumulativeDifferences, rebase, referencePosition } from '@/lib/comparison'

describe('rebase', () => {
  it('rescales Levels so the first day of the Window is 100', () => {
    expect(rebase([50, 55, 40])).toEqual([100, 110, 80])
  })
})

describe('cumulativeDifference', () => {
  const expectCloseTo = (actual: number[], expected: number[]) => {
    expect(actual).toHaveLength(expected.length)
    expected.forEach((e, i) => expect(actual[i]).toBeCloseTo(e, 9))
  }

  it('is 0 at the start of the Window and the running sum of Index minus Reference Daily Returns, in %', () => {
    // Benchmark Daily Returns: +10%, -10%. Strategy Daily Returns: +20%, -10%.
    // Differences: +10pp, 0pp, so the running sum is 0, 10, 10.
    const benchmark = [100, 110, 99]
    const strategy = [100, 120, 108]
    expectCloseTo(cumulativeDifference(benchmark, strategy), [0, 10, 10])
  })

  it('goes negative when the Strategy lags the Benchmark', () => {
    // Daily Returns: Benchmark +10%, +10%. Strategy 0%, -10%. Differences: -10pp, -20pp.
    const benchmark = [100, 110, 121]
    const strategy = [50, 50, 45]
    expectCloseTo(cumulativeDifference(benchmark, strategy), [0, -10, -30])
  })

  it('does not depend on where the Indices start', () => {
    const a = cumulativeDifference([100, 110, 99], [100, 120, 108])
    const b = cumulativeDifference([1000, 1100, 990], [7, 8.4, 7.56])
    expectCloseTo(a, b)
  })
})

describe('cumulativeDifferences', () => {
  const expectLineCloseTo = (actual: number[] | null, expected: number[] | null) => {
    if (expected === null) return expect(actual).toBeNull()
    expect(actual).toHaveLength(expected.length)
    expected.forEach((e, i) => expect(actual![i]).toBeCloseTo(e, 9))
  }
  const expectDifferences = (
    actual: ReturnType<typeof cumulativeDifferences>,
    expected: { benchmark: number[] | null; strategies: (number[] | null)[] },
  ) => {
    expectLineCloseTo(actual.benchmark, expected.benchmark)
    expect(actual.strategies).toHaveLength(expected.strategies.length)
    actual.strategies.forEach((line, s) => expectLineCloseTo(line, expected.strategies[s]))
  }

  // Benchmark Daily Returns: +10%, -10%.
  const benchmark = [100, 110, 99]
  const strategies = [
    [100, 120, 108], // +20%, -10%
    [50, 50, 45], // 0%, -10%
    [100, 110, 99], // tracks the Benchmark exactly
  ]

  it('gives each Strategy its own Cumulative Difference against the Benchmark, in Strategy order', () => {
    expectDifferences(cumulativeDifferences(benchmark, strategies, null), {
      benchmark: null,
      strategies: [
        [0, 10, 10],
        [0, -10, -10],
        [0, 0, 0],
      ],
    })
  })

  it('measures the Benchmark and the other Strategies against a Strategy chosen as the Reference', () => {
    // Against the first Strategy (+20%, -10%): the Benchmark is -10pp, 0pp; the second Strategy
    // -20pp, 0pp; the third tracks the Benchmark. The Reference has no line of its own.
    expectDifferences(cumulativeDifferences(benchmark, strategies, 0), {
      benchmark: [0, -10, -10],
      strategies: [null, [0, -20, -20], [0, -10, -10]],
    })
  })

  it('has no Strategy lines when there are no Strategies', () => {
    expect(cumulativeDifferences([100, 110], [], null)).toEqual({ benchmark: null, strategies: [] })
  })
})

describe('referencePosition', () => {
  const onShow = [{ name: 'B' }, { name: 'D' }]

  it('finds the Strategy chosen as the Reference among the Strategies on show', () => {
    expect(referencePosition(onShow, 'D')).toBe(1)
  })

  it('is null, for the Benchmark, when no Strategy is chosen', () => {
    expect(referencePosition(onShow, null)).toBeNull()
  })

  it('is null while the chosen Strategy is not on show', () => {
    expect(referencePosition(onShow, 'C')).toBeNull()
  })
})
