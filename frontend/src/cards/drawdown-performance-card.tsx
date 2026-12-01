import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { BarChart } from '@/charts/bar-chart'
import { ChartCard } from '@/components/chart-card'
import { DEFAULT_PERIOD_COUNT, PeriodCountField } from '@/components/period-count-field'
import { WindowFields } from '@/components/window-fields'
import { useDrawdownPerformance } from '@/lib/queries'
import { strategyColor } from '@/lib/colors'
import { withSlots } from '@/lib/strategies'
import { useWindowForm } from '@/lib/window-form'

export function DrawdownPerformanceCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, strategyNames, range } = useWindowForm(history)
  const [count, setCount] = useState(DEFAULT_PERIOD_COUNT)

  const performance = useDrawdownPerformance(applied.benchmark, strategyNames, range, count)

  const data = performance.data
  const [benchmark, ...returns] = data?.series ?? []
  const bars = withSlots(strategies, returns)

  return (
    <ChartCard
      title="Drawdown Performance Chart"
      description="Return of the Benchmark and each Strategy from the start to the end of each of the Benchmark's deepest Drawdown Periods."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
          <PeriodCountField value={count} onChange={setCount} />
        </div>
      }
      legend={benchmark && { benchmark: benchmark.name, strategies: bars }}
      isFetching={performance.isFetching}
      error={performance.error}
      emptyReason={data?.categories.length === 0 ? 'No Drawdown Periods in this Window.' : undefined}
    >
      {data && benchmark && (
        <BarChart
          categories={data.categories}
          tooltipTitles={data.tooltip_titles}
          series={[benchmark, ...bars]}
          strategyColors={bars.map((s) => strategyColor(s.slot))}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
