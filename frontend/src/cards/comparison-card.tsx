import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { ComparisonChart } from '@/charts/comparison-chart'
import { ChartCard } from '@/components/chart-card'
import { LabelledCheckbox } from '@/components/labelled-checkbox'
import { WindowFields } from '@/components/window-fields'
import type { AxisSide } from '@/lib/axis-side'
import { cumulativeDifferences } from '@/lib/comparison'
import { useWindowLevels } from '@/lib/queries'
import { useWindowForm } from '@/lib/window-form'

interface ComparisonCardProps extends CardProps {
  /** Changes the shared Axis Side; only this card offers the control. */
  onAxisSideChange: (side: AxisSide) => void
}

export function ComparisonCard({ history, axisSide, onAxisSideChange }: ComparisonCardProps) {
  const { form, applied, strategies, range } = useWindowForm(history)
  const [rebased, setRebased] = useState(false)
  const [logScale, setLogScale] = useState(false)

  const strategyNames = strategies.map((s) => s.name)
  const { levels, sliced, shown } = useWindowLevels(applied.benchmark, strategyNames, range, rebased)

  // Computed from `sliced`, not `shown`, so toggling Rebase leaves the Cumulative Differences untouched.
  const differences =
    sliced && cumulativeDifferences(sliced.benchmark.values, sliced.strategies.map((s) => s.values))
  const strategyLines =
    shown &&
    differences &&
    strategies.map((s, i) => ({ ...s, levels: shown.strategies[i], difference: differences[i] }))

  return (
    <ChartCard
      title="Comparison Chart"
      description="Levels of the Benchmark and Strategies over the Window, with each Strategy's Cumulative Difference below."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
          <LabelledCheckbox label="Rebase to 100" checked={rebased} onCheckedChange={setRebased} />
          <LabelledCheckbox label="Log scale" checked={logScale} onCheckedChange={setLogScale} />
          <LabelledCheckbox
            label="Y-axis on left"
            checked={axisSide === 'left'}
            onCheckedChange={(left) => onAxisSideChange(left ? 'left' : 'right')}
          />
        </div>
      }
      legend={sliced && { benchmark: sliced.benchmark.name, strategies }}
      isFetching={levels.isFetching}
      error={levels.error}
      emptyReason={sliced && sliced.dates.length < 2 ? 'Not enough data in this Window.' : undefined}
    >
      {sliced && shown && strategyLines && (
        <ComparisonChart
          dates={sliced.dates}
          benchmark={shown.benchmark}
          strategies={strategyLines}
          logScale={logScale}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
