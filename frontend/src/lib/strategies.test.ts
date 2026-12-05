import { describe, expect, it } from 'vitest'

import { addStrategy, chooseBenchmark, removeStrategy, selectedStrategies, withSlots } from '@/lib/strategies'

describe('addStrategy', () => {
  it('puts a new Strategy in the lowest free slot', () => {
    expect(addStrategy(['A', null, 'C', null, null], 'D')).toEqual(['A', 'D', 'C', null, null])
  })

  it('leaves the Strategies alone when all five slots are taken', () => {
    expect(addStrategy(['A', 'B', 'C', 'D', 'E'], 'F')).toEqual(['A', 'B', 'C', 'D', 'E'])
  })

  it('does not select a Strategy twice', () => {
    expect(addStrategy([null, 'B', null, null, null], 'B')).toEqual([null, 'B', null, null, null])
  })
})

describe('removeStrategy', () => {
  it('frees only its slot, so the other Strategies keep their slots and colours', () => {
    expect(removeStrategy(['A', 'B', 'C', null, null], 'B')).toEqual(['A', null, 'C', null, null])
  })

  it('frees a slot that the next new Strategy takes', () => {
    const slots = addStrategy(removeStrategy(['A', 'B', 'C', null, null], 'A'), 'D')
    expect(slots).toEqual(['D', 'B', 'C', null, null])
  })
})

describe('selectedStrategies', () => {
  it('lists the Strategies in slot order, each with its slot, skipping free slots', () => {
    expect(selectedStrategies([null, 'B', null, 'D', null])).toEqual([
      { name: 'B', slot: 1 },
      { name: 'D', slot: 3 },
    ])
  })
})

describe('withSlots', () => {
  const selected = [
    { name: 'B', slot: 1 },
    { name: 'D', slot: 3 },
  ]

  it('pairs each selected Strategy with the series of its name, dropping Strategies no longer selected', () => {
    const series = [
      { name: 'B', values: [3] },
      { name: 'C', values: [2] },
      { name: 'D', values: [1] },
    ]
    expect(withSlots(selected, series)).toEqual([
      { name: 'B', values: [3], slot: 1 },
      { name: 'D', values: [1], slot: 3 },
    ])
  })

  it('lists them in slot order, whatever order the series on show came in', () => {
    // The series were asked for before B and D swapped slots.
    const series = [
      { name: 'D', values: [1] },
      { name: 'B', values: [3] },
    ]
    expect(withSlots(selected, series).map((s) => s.name)).toEqual(['B', 'D'])
  })

  it('leaves out a selected Strategy that has no series yet', () => {
    expect(withSlots(selected, [{ name: 'D', values: [1] }])).toEqual([{ name: 'D', values: [1], slot: 3 }])
  })
})

describe('chooseBenchmark', () => {
  it('removes the new Benchmark from the Strategies, freeing its slot', () => {
    expect(chooseBenchmark({ benchmark: 'X', strategies: ['A', 'B', 'C', null, null] }, 'B')).toEqual({
      benchmark: 'B',
      strategies: ['A', null, 'C', null, null],
    })
  })

  it('makes the old Benchmark the Strategy, in slot 1, when the new Benchmark was the only Strategy', () => {
    expect(chooseBenchmark({ benchmark: 'X', strategies: [null, null, 'C', null, null] }, 'C')).toEqual({
      benchmark: 'C',
      strategies: ['X', null, null, null, null],
    })
  })

  it('leaves no Strategy when the old Benchmark was None', () => {
    expect(chooseBenchmark({ benchmark: '', strategies: ['A', null, null, null, null] }, 'A')).toEqual({
      benchmark: 'A',
      strategies: [null, null, null, null, null],
    })
  })
})
