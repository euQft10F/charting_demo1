import type { ReactNode } from 'react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { CHART_THEME, strategyColor } from '@/lib/colors'
import type { SlottedStrategy } from '@/lib/strategies'
import { cn } from '@/lib/utils'

interface ChartCardProps {
  title: string
  description: string
  controls: ReactNode
  /** The legend: the Benchmark, then the Strategies in slot order, each in its slot colour. */
  legend?: { benchmark?: string; strategies?: SlottedStrategy[]; extras?: { color: string; label: string }[] }
  isFetching: boolean
  error: Error | null
  /** Set when the Window holds too little data for this chart. */
  emptyReason?: string
  /** The chart; left out until there is data to show. */
  children?: ReactNode
}

export function ChartCard({
  title,
  description,
  controls,
  legend,
  isFetching,
  error,
  emptyReason,
  children,
}: ChartCardProps) {
  const message = error ? (
    <Message tone="error">Could not load chart: {error.message}</Message>
  ) : (
    emptyReason && <Message>{emptyReason}</Message>
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {controls}
        {legend && (
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {legend.benchmark && (
              <LegendItem color={CHART_THEME.benchmark} label={`${legend.benchmark} (Benchmark)`} />
            )}
            {legend.strategies?.map((s) => (
              <LegendItem key={s.name} color={strategyColor(s.slot)} label={`${s.name} (Strategy)`} />
            ))}
            {legend.extras?.map((e) => <LegendItem key={e.label} {...e} />)}
          </div>
        )}
        <div className="relative h-80">
          {message || children}
          {isFetching && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">
              <Spinner className="size-8 text-primary" />
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

function LegendItem({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-0.5 w-4 rounded" style={{ backgroundColor: color }} />
      {label}
    </span>
  )
}

function Message({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return (
    <div
      className={cn(
        'flex h-full items-center justify-center rounded-md border border-dashed text-sm',
        tone === 'error' ? 'text-destructive' : 'text-muted-foreground',
      )}
    >
      {children}
    </div>
  )
}
