import { useState } from 'react'

import { BarsCard } from '@/cards/bars-card'
import type { CardProps } from '@/cards/card-props'
import { DEFAULT_PERIOD_COUNT, PeriodCountField } from '@/components/period-count-field'
import { WindowFields } from '@/components/window-fields'
import { useDrawdownPerformance } from '@/lib/queries'
import { useWindowSelection } from '@/lib/window-selection'

export function DrawdownPerformanceCard({ indices, axisSide, shownUpload }: CardProps) {
  const { selection, setSelection, benchmark, strategies, strategyNames, range } = useWindowSelection(indices, shownUpload)
  const [count, setCount] = useState(DEFAULT_PERIOD_COUNT)

  const performance = useDrawdownPerformance(benchmark, strategyNames, range, count, indices)

  return (
    <BarsCard
      title="Drawdown Performance Chart"
      description="Return of the Benchmark and each Strategy from the start to the end of each of the Benchmark's deepest Drawdown Periods."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields value={selection} onChange={setSelection} indices={indices} />
          <PeriodCountField value={count} onChange={setCount} />
        </div>
      }
      query={performance}
      strategies={strategies}
      emptyMessage="No Drawdown Periods in this Window."
      axisSide={axisSide}
    />
  )
}
