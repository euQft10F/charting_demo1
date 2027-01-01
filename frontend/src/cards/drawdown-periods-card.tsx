import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { levelsEmptyMessage } from '@/cards/empty-reason'
import { DrawdownPeriodsChart } from '@/charts/drawdown-periods-chart'
import { ChartCard } from '@/components/chart-card'
import { LabelledCheckbox } from '@/components/labelled-checkbox'
import { DEFAULT_PERIOD_COUNT, PeriodCountField } from '@/components/period-count-field'
import { WindowFields } from '@/components/window-fields'
import { periodsToShade } from '@/lib/drawdown-periods'
import { useDrawdownPeriods, useWindowLevels } from '@/lib/queries'
import { useWindowSelection } from '@/lib/window-selection'

export function DrawdownPeriodsCard({ indices, axisSide, shownUpload }: CardProps) {
  const { selection, setSelection, benchmark, strategies, strategyNames, range } = useWindowSelection(indices, shownUpload)
  const [count, setCount] = useState(DEFAULT_PERIOD_COUNT)
  const [rebased, setRebased] = useState(true)

  const { levels, sliced, shown } = useWindowLevels(benchmark, strategies, selection.window, indices, rebased)
  const periods = useDrawdownPeriods(benchmark, strategyNames, range, count, indices)

  return (
    <ChartCard
      title="Drawdown Periods Chart"
      description="Levels of the Benchmark and Strategies, with the Benchmark's deepest Drawdown Periods shaded from peak to trough."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields value={selection} onChange={setSelection} indices={indices} />
          <PeriodCountField value={count} onChange={setCount} />
          <LabelledCheckbox label="Rebase to 100" checked={rebased} onCheckedChange={setRebased} />
        </div>
      }
      legend={sliced && { benchmark: sliced.benchmark.name, strategies: sliced.strategies }}
      isFetching={levels.isFetching || periods.isFetching}
      error={levels.error ?? periods.error}
      emptyReason={levelsEmptyMessage(levels.data?.dates, sliced?.dates)}
    >
      {sliced && shown && (
        <DrawdownPeriodsChart
          dates={sliced.dates}
          benchmark={shown.benchmark}
          strategies={shown.strategies}
          periods={periodsToShade(periods.data, levels.isPlaceholderData)}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
