import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { DrawdownPeriodsChart } from '@/charts/drawdown-periods-chart'
import { ChartCard } from '@/components/chart-card'
import { LabelledCheckbox } from '@/components/labelled-checkbox'
import { DEFAULT_PERIOD_COUNT, PeriodCountField } from '@/components/period-count-field'
import { WindowFields } from '@/components/window-fields'
import { periodsToShade } from '@/lib/drawdown-periods'
import { useDrawdownPeriods, useWindowLevels } from '@/lib/queries'
import { useWindowForm } from '@/lib/window-form'

export function DrawdownPeriodsCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, range } = useWindowForm(history)
  const [count, setCount] = useState(DEFAULT_PERIOD_COUNT)
  const [rebased, setRebased] = useState(true)

  const { levels, sliced, shown } = useWindowLevels(applied.benchmark, strategies, range, rebased)
  const periods = useDrawdownPeriods(applied.benchmark, range, count)

  return (
    <ChartCard
      title="Drawdown Periods Chart"
      description="Levels of the Benchmark and Strategies, with the Benchmark's deepest Drawdown Periods shaded from peak to trough."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
          <PeriodCountField value={count} onChange={setCount} />
          <LabelledCheckbox label="Rebase to 100" checked={rebased} onCheckedChange={setRebased} />
        </div>
      }
      legend={sliced && { benchmark: sliced.benchmark.name, strategies: sliced.strategies }}
      isFetching={levels.isFetching || periods.isFetching}
      error={levels.error ?? periods.error}
      emptyReason={sliced && sliced.dates.length < 2 ? 'Not enough data in this Window.' : undefined}
    >
      {sliced && shown && (
        <DrawdownPeriodsChart
          dates={sliced.dates}
          benchmark={shown.benchmark}
          strategies={shown.strategies}
          periods={periodsToShade(periods, applied.benchmark, sliced.benchmark.name)}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
