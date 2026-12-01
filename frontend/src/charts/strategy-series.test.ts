import { BaselineSeries, LineSeries, type IChartApi } from 'lightweight-charts'
import { describe, expect, it } from 'vitest'

import { strategyLineOptions } from '@/charts/lightweight'
import { StrategySeries } from '@/charts/strategy-series'
import { strategyColor } from '@/lib/colors'

/** A stand-in for a Lightweight Charts chart that records what each line was given. */
function fakeChart() {
  const lines: {
    type: unknown
    options: Record<string, unknown>
    pane?: number
    data: unknown[]
    setDataCalls: number
    removed: boolean
  }[] = []
  const chart = {
    addSeries: (type: unknown, options: Record<string, unknown> = {}, pane?: number) => {
      const line = { type, options: { ...options }, pane, data: [] as unknown[], setDataCalls: 0, removed: false }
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

const strategyLines = (chart: IChartApi) => new StrategySeries(chart, LineSeries, strategyLineOptions)

describe('StrategySeries', () => {
  it('draws one line per Strategy in its slot colour, on the given axis', () => {
    const { chart, live } = fakeChart()
    strategyLines(chart).sync(
      dates,
      [
        { name: 'A', slot: 0, values: [100, 101] },
        { name: 'C', slot: 2, values: [100, 99] },
      ],
      'left',
    )

    expect(live().map((l) => [l.options.color, l.options.priceScaleId, l.data])).toEqual([
      [strategyColor(0), 'left', [{ time: '2024-01-02', value: 100 }, { time: '2024-01-03', value: 101 }]],
      [strategyColor(2), 'left', [{ time: '2024-01-02', value: 100 }, { time: '2024-01-03', value: 99 }]],
    ])
  })

  it('removes only the line of a removed Strategy without redrawing the others', () => {
    const { chart, lines, live } = fakeChart()
    const series = strategyLines(chart)
    const a = { name: 'A', slot: 0, values: [100, 101] }
    const b = { name: 'B', slot: 1, values: [100, 102] }
    series.sync(dates, [a, b], 'right')

    series.sync(dates, [b], 'right')

    expect(lines).toHaveLength(2)
    expect(live().map((l) => l.options.color)).toEqual([strategyColor(1)])
    expect(lines[1].setDataCalls).toBe(1)
  })

  it('adds a line for an added Strategy without redrawing the others', () => {
    const { chart, lines, live } = fakeChart()
    const series = strategyLines(chart)
    const a = { name: 'A', slot: 0, values: [100, 101] }
    series.sync(dates, [a], 'right')

    series.sync(dates, [a, { name: 'B', slot: 1, values: [100, 102] }], 'right')

    expect(live().map((l) => l.options.color)).toEqual([strategyColor(0), strategyColor(1)])
    expect(lines[0].setDataCalls).toBe(1)
  })

  it('redraws a line whose values changed, and moves every line to a new axis', () => {
    const { chart, lines } = fakeChart()
    const series = strategyLines(chart)
    series.sync(dates, [{ name: 'A', slot: 0, values: [100, 101] }], 'right')

    series.sync(dates, [{ name: 'A', slot: 0, values: [50, 50.5] }], 'left')

    expect(lines).toHaveLength(1)
    expect(lines[0].options.priceScaleId).toBe('left')
    expect(lines[0].data).toEqual([
      { time: '2024-01-02', value: 50 },
      { time: '2024-01-03', value: 50.5 },
    ])
  })

  it('makes series of the given kind, in the given pane, styled from the slot colour', () => {
    const { chart, lines } = fakeChart()
    new StrategySeries(chart, BaselineSeries, (color) => ({ topLineColor: color }), 1).sync(
      dates,
      [{ name: 'A', slot: 3, values: [0, -1] }],
      'right',
    )

    expect(lines[0]).toMatchObject({ type: BaselineSeries, pane: 1, options: { topLineColor: strategyColor(3) } })
  })
})
