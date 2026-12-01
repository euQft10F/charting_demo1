import { useState } from 'react'

import type { CardProps } from '@/cards/card-props'
import { BarChart } from '@/charts/bar-chart'
import { ChartCard } from '@/components/chart-card'
import { SegmentedField } from '@/components/segmented-field'
import { WindowFields } from '@/components/window-fields'
import { RETURN_FREQUENCIES, type ReturnFrequency } from '@/lib/api'
import { usePerformanceBuckets } from '@/lib/queries'
import { strategyColor } from '@/lib/colors'
import { withSlots } from '@/lib/strategies'
import { useWindowForm } from '@/lib/window-form'

export function PerformanceBucketsCard({ history, axisSide }: CardProps) {
  const { form, applied, strategies, strategyNames, range } = useWindowForm(history)
  const [frequency, setFrequency] = useState<ReturnFrequency>('daily')

  const buckets = usePerformanceBuckets({
    benchmark: applied.benchmark,
    strategies: strategyNames,
    ...range,
    frequency,
  })

  const data = buckets.data
  const [benchmark, ...strategySeries] = data?.series ?? []
  const bars = withSlots(strategies, strategySeries)

  return (
    <ChartCard
      title="Performance Buckets Chart"
      description={`Mean ${frequency} return of the Benchmark and each Strategy in each Performance Bucket, ranked by the Benchmark's ${frequency} return.`}
      controls={
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <WindowFields control={form.control} indices={history.indices} />
          <SegmentedField label="Returns" options={RETURN_FREQUENCIES} value={frequency} onChange={setFrequency} />
        </div>
      }
      legend={benchmark && { benchmark: benchmark.name, strategies: bars }}
      isFetching={buckets.isFetching}
      error={buckets.error}
      emptyReason={data?.categories.length === 0 ? 'Not enough data in this Window.' : undefined}
    >
      {data && benchmark && (
        <BarChart
          categories={data.categories}
          series={[benchmark, ...bars]}
          strategyColors={bars.map((b) => strategyColor(b.slot))}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
