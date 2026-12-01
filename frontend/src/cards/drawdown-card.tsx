import type { CardProps } from '@/cards/card-props'
import { DrawdownChart } from '@/charts/drawdown-chart'
import { ChartCard } from '@/components/chart-card'
import { WindowFields } from '@/components/window-fields'
import { useWindowForm } from '@/lib/window-form'
import { strategyColor } from '@/lib/colors'
import { useDrawdowns } from '@/lib/queries'

export function DrawdownCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, range } = useWindowForm(history, { optionalIndices: true })
  // Plots only the first Strategy, for now.
  const [first] = strategies
  const drawdowns = useDrawdowns(applied.benchmark, first?.name ?? '', range)
  const data = drawdowns.data

  return (
    <ChartCard
      title="Drawdown Chart"
      description="Drawdowns of the Benchmark and first Strategy over the Window; set the Benchmark to None or deselect every Strategy to show just one."
      controls={<WindowFields control={form.control} indices={history.indices} optionalIndices />}
      legend={data && { benchmark: data.benchmark?.name, strategies: first ? [first] : [] }}
      isFetching={drawdowns.isFetching}
      error={drawdowns.error}
      emptyReason={data && data.dates.length < 2 ? 'Not enough data in this Window.' : undefined}
    >
      {data && (
        <DrawdownChart
          dates={data.dates}
          benchmark={data.benchmark?.values}
          strategy={data.strategy?.values}
          strategyColor={strategyColor(first?.slot ?? 0)}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
