import { useState } from 'react'

import { BarsCard } from '@/cards/bars-card'
import type { CardProps } from '@/cards/card-props'
import { NOT_ENOUGH_DATA } from '@/cards/empty-reason'
import { SegmentedField } from '@/components/segmented-field'
import { WindowFields } from '@/components/window-fields'
import { RETURN_FREQUENCIES, type ReturnFrequency } from '@/lib/api'
import { usePerformanceBuckets } from '@/lib/queries'
import { useWindowForm } from '@/lib/window-form'

export function PerformanceBucketsCard({ history, axisSide }: CardProps) {
  const { control, benchmark, strategies, strategyNames, range } = useWindowForm(history)
  const [frequency, setFrequency] = useState<ReturnFrequency>('daily')

  const buckets = usePerformanceBuckets({ benchmark, strategies: strategyNames, ...range, frequency })

  return (
    <BarsCard
      title="Performance Buckets Chart"
      description={`Mean ${frequency} return of the Benchmark and each Strategy in each Performance Bucket, ranked by the Benchmark's ${frequency} return.`}
      controls={
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <WindowFields control={control} indices={history.indices} />
          <SegmentedField label="Returns" options={RETURN_FREQUENCIES} value={frequency} onChange={setFrequency} />
        </div>
      }
      query={buckets}
      strategies={strategies}
      emptyMessage={NOT_ENOUGH_DATA}
      axisSide={axisSide}
    />
  )
}
