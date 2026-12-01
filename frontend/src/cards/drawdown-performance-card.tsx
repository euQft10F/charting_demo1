import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { BarChart } from '@/charts/bar-chart'
import { ChartCard } from '@/components/chart-card'
import { DEFAULT_PERIOD_COUNT, PeriodCountField } from '@/components/period-count-field'
import { WindowFields } from '@/components/window-fields'
import { useDrawdownPerformance } from '@/lib/queries'
import { selectedStrategies } from '@/lib/strategies'
import { useWindowForm } from '@/lib/window-form'

export function DrawdownPerformanceCard({ history, axisSide }: CardProps) {
  const { form, applied, range } = useWindowForm(history)
  // Plots only the first Strategy, for now.
  const [first] = selectedStrategies(applied.strategies)
  const [count, setCount] = useState(DEFAULT_PERIOD_COUNT)

  const performance = useDrawdownPerformance(applied.benchmark, first.name, range, count)

  const data = performance.data
  const [benchmark, strategy] = data?.series ?? []

  return (
    <ChartCard
      title="Drawdown Performance Chart"
      description="Return of the Benchmark and first Strategy from the start to the end of each of the Benchmark's deepest Drawdown Periods."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
          <PeriodCountField value={count} onChange={setCount} />
        </div>
      }
      legend={
        benchmark && strategy && { benchmark: benchmark.name, strategies: [{ name: strategy.name, slot: first.slot }] }
      }
      isFetching={performance.isFetching}
      error={performance.error}
      emptyReason={data?.categories.length === 0 ? 'No Drawdown Periods in this Window.' : undefined}
    >
      {data && (
        <BarChart categories={data.categories} series={data.series} strategySlot={first.slot} axisSide={axisSide} />
      )}
    </ChartCard>
  )
}
