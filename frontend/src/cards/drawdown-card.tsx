import type { CardProps } from '@/cards/card-props'
import { DrawdownChart } from '@/charts/drawdown-chart'
import { ChartCard } from '@/components/chart-card'
import { WindowFields } from '@/components/window-fields'
import { useWindowForm } from '@/lib/window-form'
import { useDrawdowns } from '@/lib/queries'

export function DrawdownCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, range } = useWindowForm(history, { optionalBenchmark: true })
  const drawdowns = useDrawdowns(
    applied.benchmark,
    strategies.map((s) => s.name),
    range,
  )
  const data = drawdowns.data
  // Pairs each Drawdown series with its Strategy's slot. While a new selection loads, the previous
  // response stays on show, minus any Strategy no longer selected.
  const slots = new Map(strategies.map((s) => [s.name, s.slot]))
  const lines = data?.strategies.flatMap(({ name, values }) => {
    const slot = slots.get(name)
    return slot === undefined ? [] : [{ name, slot, values }]
  })

  return (
    <ChartCard
      title="Drawdown Chart"
      description="Drawdowns of the Benchmark and Strategies over the Window; set the Benchmark to None to show just the Strategies."
      controls={<WindowFields control={form.control} indices={history.indices} optionalBenchmark />}
      legend={data && { benchmark: data.benchmark?.name, strategies: lines }}
      isFetching={drawdowns.isFetching}
      error={drawdowns.error}
      emptyReason={data && data.dates.length < 2 ? 'Not enough data in this Window.' : undefined}
    >
      {data && lines && (
        <DrawdownChart
          dates={data.dates}
          benchmark={data.benchmark?.values}
          strategies={lines}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
