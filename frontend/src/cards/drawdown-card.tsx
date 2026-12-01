import type { CardProps } from '@/cards/card-props'
import { DrawdownChart } from '@/charts/drawdown-chart'
import { ChartCard } from '@/components/chart-card'
import { WindowFields } from '@/components/window-fields'
import { useWindowForm } from '@/lib/window-form'
import { useDrawdowns } from '@/lib/queries'
import { withSlots } from '@/lib/strategies'

export function DrawdownCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, strategyNames, range } = useWindowForm(history, {
    optionalBenchmark: true,
  })
  const drawdowns = useDrawdowns(applied.benchmark, strategyNames, range)
  const data = drawdowns.data
  const lines = data && withSlots(strategies, data.strategies)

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
