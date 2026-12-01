import type { IChartApi } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'

import { StrategyLines } from '@/charts/strategy-lines'

/** A stand-in for a Lightweight Charts chart that records what each line was given. */
function fakeChart() {
  const lines: {
    options: Record<string, unknown>
    pane?: number
    data: unknown[]
    setDataCalls: number
    removed: boolean
  }[] = []
  const chart = {
    addSeries: (_type: unknown, options: Record<string, unknown> = {}, pane?: number) => {
      const line = { options: { ...options }, pane, data: [] as unknown[], setDataCalls: 0, removed: false }
      lines.push(line)
      return {
        applyOptions: (o: Record<string, unknown>) => Object.assign(line.options, o),
        setData: (d: unknown[]) => {
          line.data = d
          line.setDataCalls++
        },
        _line: line,
      }
    },
    removeSeries: (series: { _line: (typeof lines)[number] }) => {
      series._line.removed = true
    },
  }
  return { chart: chart as unknown as IChartApi, lines, live: () => lines.filter((l) => !l.removed) }
}

const dates = ['2024-01-02', '2024-01-03']

describe('StrategyLines', () => {
  it('draws one line per Strategy in its slot colour, on the given axis', () => {
    const { chart, live } = fakeChart()
    new StrategyLines(chart).sync(
      dates,
      [
        { name: 'A', slot: 0, values: [100, 101] },
        { name: 'C', slot: 2, values: [100, 99] },
      ],
      'left',
    )

    expect(live().map((l) => [l.options.color, l.options.priceScaleId, l.data])).toEqual([
      ['#d0202e', 'left', [{ time: '2024-01-02', value: 100 }, { time: '2024-01-03', value: 101 }]],
      ['#e8a000', 'left', [{ time: '2024-01-02', value: 100 }, { time: '2024-01-03', value: 99 }]],
    ])
  })

  it('removes only the line of a removed Strategy without redrawing the others', () => {
    const { chart, lines, live } = fakeChart()
    const strategyLines = new StrategyLines(chart)
    const a = { name: 'A', slot: 0, values: [100, 101] }
    const b = { name: 'B', slot: 1, values: [100, 102] }
    strategyLines.sync(dates, [a, b], 'right')

    strategyLines.sync(dates, [b], 'right')

    expect(lines).toHaveLength(2)
    expect(live().map((l) => l.options.color)).toEqual(['#257de0'])
    expect(lines[1].setDataCalls).toBe(1)
  })

  it('adds a line for an added Strategy without redrawing the others', () => {
    const { chart, lines, live } = fakeChart()
    const strategyLines = new StrategyLines(chart)
    const a = { name: 'A', slot: 0, values: [100, 101] }
    strategyLines.sync(dates, [a], 'right')

    strategyLines.sync(dates, [a, { name: 'B', slot: 1, values: [100, 102] }], 'right')

    expect(live().map((l) => l.options.color)).toEqual(['#d0202e', '#257de0'])
    expect(lines[0].setDataCalls).toBe(1)
  })

  it('redraws a line whose values changed, and moves every line to a new axis', () => {
    const { chart, lines } = fakeChart()
    const strategyLines = new StrategyLines(chart)
    strategyLines.sync(dates, [{ name: 'A', slot: 0, values: [100, 101] }], 'right')

    strategyLines.sync(dates, [{ name: 'A', slot: 0, values: [50, 50.5] }], 'left')

    expect(lines).toHaveLength(1)
    expect(lines[0].options.priceScaleId).toBe('left')
    expect(lines[0].data).toEqual([
      { time: '2024-01-02', value: 50 },
      { time: '2024-01-03', value: 50.5 },
    ])
  })

  it('makes new lines with the given options, in the given pane', () => {
    const { chart, lines } = fakeChart()
    new StrategyLines(chart, { priceLineVisible: false }, 1).sync(
      dates,
      [{ name: 'A', slot: 0, values: [0, -1] }],
      'right',
    )

    expect(lines[0]).toMatchObject({ pane: 1, options: { lineWidth: 2, priceLineVisible: false } })
  })
})
