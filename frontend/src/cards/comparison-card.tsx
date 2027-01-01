import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { levelsEmptyMessage } from '@/cards/empty-reason'
import { ComparisonChart } from '@/charts/comparison-chart'
import { ChartCard } from '@/components/chart-card'
import { LabelledCheckbox } from '@/components/labelled-checkbox'
import { ReferenceField } from '@/components/reference-field'
import { WindowFields } from '@/components/window-fields'
import type { AxisSide } from '@/lib/axis-side'
import { cumulativeDifferences, referencePosition } from '@/lib/comparison'
import { useWindowLevels } from '@/lib/queries'
import { useWindowSelection } from '@/lib/window-selection'

interface ComparisonCardProps extends CardProps {
  /** Changes the shared Axis Side; only this card offers the control. */
  onAxisSideChange: (side: AxisSide) => void
}

export function ComparisonCard({ indices, axisSide, shownUpload, onAxisSideChange }: ComparisonCardProps) {
  const { selection, setSelection, benchmark, strategies } = useWindowSelection(indices, shownUpload)
  const [rebased, setRebased] = useState(true)
  const [logScale, setLogScale] = useState(false)
  const [showDifference, setShowDifference] = useState(true)
  // The Strategy chosen as the Reference, or null for the Benchmark.
  const [reference, setReference] = useState<string | null>(null)

  const { levels, sliced, shown } = useWindowLevels(benchmark, strategies, selection.window, indices, rebased)

  // A Reference Strategy that is no longer selected, or not on show yet, falls back to the Benchmark.
  const position = sliced ? referencePosition(sliced.strategies, reference) : null
  const activeReference = position === null ? null : reference
  // Computed from `sliced`, not `shown`: Rebase makes no difference to Daily Returns.
  const differences =
    sliced &&
    cumulativeDifferences(sliced.benchmark.values, sliced.strategies.map((s) => s.values), position)
  const strategyComparisons =
    shown && differences && shown.strategies.map((s, i) => ({ ...s, difference: differences.strategies[i] }))

  return (
    <ChartCard
      title="Comparison Chart"
      description="Levels of the Benchmark and Strategies over the Window, optionally with each one's Cumulative Difference against the chosen Reference below."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields value={selection} onChange={setSelection} indices={indices} />
          <LabelledCheckbox
            label="Cumulative Difference"
            checked={showDifference}
            onCheckedChange={setShowDifference}
          />
          {sliced && (
            <ReferenceField
              benchmark={sliced.benchmark.name}
              strategies={sliced.strategies.map((s) => s.name)}
              value={activeReference}
              onChange={setReference}
              disabled={!showDifference}
            />
          )}
          <LabelledCheckbox label="Rebase to 100" checked={rebased} onCheckedChange={setRebased} />
          <LabelledCheckbox label="Log scale" checked={logScale} onCheckedChange={setLogScale} />
          <LabelledCheckbox
            label="Y-axis on left"
            checked={axisSide === 'left'}
            onCheckedChange={(left) => onAxisSideChange(left ? 'left' : 'right')}
          />
        </div>
      }
      legend={sliced && { benchmark: sliced.benchmark.name, strategies: sliced.strategies }}
      isFetching={levels.isFetching}
      error={levels.error}
      emptyReason={levelsEmptyMessage(levels.data?.dates, sliced?.dates)}
    >
      {sliced && shown && differences && strategyComparisons && (
        <ComparisonChart
          dates={sliced.dates}
          benchmark={shown.benchmark}
          benchmarkDifference={differences.benchmark}
          strategies={strategyComparisons}
          showDifference={showDifference}
          reference={activeReference ?? sliced.benchmark.name}
          logScale={logScale}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
