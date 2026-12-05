import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { ComparisonChart } from '@/charts/comparison-chart'
import { ChartCard } from '@/components/chart-card'
import { LabelledCheckbox } from '@/components/labelled-checkbox'
import { ReferenceField } from '@/components/reference-field'
import { WindowFields } from '@/components/window-fields'
import type { AxisSide } from '@/lib/axis-side'
import { cumulativeDifferences, referenceIndex } from '@/lib/comparison'
import { useWindowLevels } from '@/lib/queries'
import { useWindowForm } from '@/lib/window-form'

interface ComparisonCardProps extends CardProps {
  /** Changes the shared Axis Side; only this card offers the control. */
  onAxisSideChange: (side: AxisSide) => void
}

export function ComparisonCard({ history, axisSide, onAxisSideChange }: ComparisonCardProps) {
  const { form, applied, strategies, range } = useWindowForm(history)
  const [rebased, setRebased] = useState(true)
  const [logScale, setLogScale] = useState(false)
  const [showDifference, setShowDifference] = useState(true)
  // The Strategy chosen as the Reference, or null for the Benchmark.
  const [reference, setReference] = useState<string | null>(null)

  const { levels, sliced, shown } = useWindowLevels(applied.benchmark, strategies, range, rebased)

  // A Reference Strategy that is no longer selected, or not on show yet, falls back to the Benchmark.
  const referenceAt = sliced ? referenceIndex(sliced.strategies, reference) : null
  const activeReference = referenceAt === null ? null : reference
  // Computed from `sliced`, not `shown`, so toggling Rebase leaves the Cumulative Differences untouched.
  const differences =
    sliced &&
    cumulativeDifferences(sliced.benchmark.values, sliced.strategies.map((s) => s.values), referenceAt)
  const strategyComparisons =
    shown &&
    differences &&
    shown.strategies.map(({ name, slot, values }, i) => ({
      name,
      slot,
      levels: values,
      difference: differences.strategies[i],
    }))

  return (
    <ChartCard
      title="Comparison Chart"
      description="Levels of the Benchmark and Strategies over the Window, optionally with each one's Cumulative Difference against the chosen Reference below."
      controls={
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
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
      emptyReason={sliced && sliced.dates.length < 2 ? 'Not enough data in this Window.' : undefined}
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
