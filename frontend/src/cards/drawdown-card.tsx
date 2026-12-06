import type { CardProps } from '@/cards/card-props'
import { tooFewDays } from '@/cards/empty-reason'
import { DrawdownChart } from '@/charts/drawdown-chart'
import { ChartCard } from '@/components/chart-card'
import { WindowFields } from '@/components/window-fields'
import { useWindowSelection } from '@/lib/window-selection'
import { useDrawdowns } from '@/lib/queries'
import { withSlots } from '@/lib/strategies'

export function DrawdownCard({ history, axisSide }: CardProps) {
  const { selection, setSelection, benchmark, strategies, strategyNames, range } = useWindowSelection(history)
  const drawdowns = useDrawdowns(benchmark, strategyNames, range)
  const data = drawdowns.data
  const lines = data && withSlots(strategies, data.strategies)

  return (
    <ChartCard
      title="Drawdown Chart"
      description="Drawdowns of the Benchmark and Strategies over the Window; set the Benchmark to None to show just the Strategies."
      controls={<WindowFields value={selection} onChange={setSelection} indices={history.indices} available={history} optionalBenchmark />}
      legend={data && { benchmark: data.benchmark?.name, strategies: lines }}
      isFetching={drawdowns.isFetching}
      error={drawdowns.error}
      emptyReason={tooFewDays(data?.dates)}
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
