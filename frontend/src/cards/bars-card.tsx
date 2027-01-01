import type { ReactNode } from 'react'

import { emptyMessageFor } from '@/cards/empty-reason'
import { BarChart } from '@/charts/bar-chart'
import { ChartCard } from '@/components/chart-card'
import type { BarsResponse } from '@/lib/api'
import type { AxisSide } from '@/lib/axis-side'
import { withSlots, type SlottedStrategy } from '@/lib/strategies'

interface BarsCardProps {
  title: string
  description: string
  controls: ReactNode
  /** The request for the bars: the Benchmark's series first, then one per Strategy. */
  query: { data?: BarsResponse; isFetching: boolean; error: Error | null }
  /** The selected Strategies, for their slot colours. */
  strategies: SlottedStrategy[]
  /** Shown when the Window gives no categories, though it has data enough. */
  emptyMessage: string
  axisSide: AxisSide
}

/** A chart card showing grouped bars for the Benchmark and Strategies. */
export function BarsCard({
  title,
  description,
  controls,
  query,
  strategies,
  emptyMessage,
  axisSide,
}: BarsCardProps) {
  const { data } = query
  const benchmark = data?.series.at(0)
  const returns = data?.series.slice(1) ?? []
  const bars = withSlots(strategies, returns)

  return (
    <ChartCard
      title={title}
      description={description}
      controls={controls}
      legend={benchmark && { benchmark: benchmark.name, strategies: bars }}
      isFetching={query.isFetching}
      error={query.error}
      emptyReason={emptyMessageFor(data?.empty_reason) ?? (data?.categories.length === 0 ? emptyMessage : undefined)}
    >
      {data && benchmark && (
        <BarChart
          categories={data.categories}
          tooltipTitles={data.tooltip_titles}
          benchmark={benchmark}
          strategies={bars}
          axisSide={axisSide}
        />
      )}
    </ChartCard>
  )
}
