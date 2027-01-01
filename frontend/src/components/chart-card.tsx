import { Maximize2, Minimize2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import { CHART_THEME, strategyColor } from '@/lib/colors'
import { required } from '@/lib/required'
import type { SlottedStrategy } from '@/lib/strategies'
import { cn } from '@/lib/utils'

interface ChartCardProps {
  title: string
  description: string
  controls: ReactNode
  /** The legend: the Benchmark, then the Strategies in slot order, each in its slot colour. */
  legend?: { benchmark?: string; strategies?: SlottedStrategy[] }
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
  const [expanded, setExpanded] = useState(false)
  // The card leaves the page flow when expanded; a placeholder of its old height stops the page below
  // it from jumping.
  const placeholder = useRef<HTMLDivElement>(null)
  const [collapsedHeight, setCollapsedHeight] = useState(0)

  useEffect(() => {
    if (!expanded) return
    const closeOnEscape = (e: KeyboardEvent) => {
      // Escape also closes the open dropdown of a control; leave that one to close first.
      if (e.key === 'Escape' && !e.defaultPrevented) setExpanded(false)
    }
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.body.style.overflow = overflow
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [expanded])

  const toggle = () => {
    if (!expanded) setCollapsedHeight(required(placeholder.current).offsetHeight)
    setExpanded(!expanded)
  }

  let message: ReactNode = null
  if (error) {
    message = <Message tone="error">Could not load chart: {error.message}</Message>
  } else if (emptyReason !== undefined) {
    message = <Message>{emptyReason}</Message>
  }

  return (
    <div ref={placeholder} style={expanded ? { height: collapsedHeight } : undefined}>
      <Card
        className={cn(expanded && 'fixed inset-0 z-40 rounded-none ring-0')}
        role={expanded ? 'dialog' : undefined}
        aria-label={expanded ? title : undefined}
      >
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
          <CardAction>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={toggle}
              aria-label={expanded ? 'Exit full screen' : 'Full screen'}
              title={expanded ? 'Exit full screen (Esc)' : 'Full screen'}
            >
              {expanded ? <Minimize2 /> : <Maximize2 />}
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className={cn('flex flex-col gap-4', expanded && 'min-h-0 flex-1')}>
          {controls}
          {legend && <Legend {...legend} />}
          <div className={cn('relative', expanded ? 'min-h-0 flex-1' : 'h-80')}>
            {message ?? children}
            {isFetching && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-card/60">
                <Spinner className="size-8 text-primary" />
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function Legend({ benchmark, strategies }: NonNullable<ChartCardProps['legend']>) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {/* Empty when the selection has no Benchmark. */}
      {benchmark !== undefined && benchmark !== '' && (
        <LegendItem color={CHART_THEME.benchmark} label={`${benchmark} (Benchmark)`} />
      )}
      {strategies?.map((s) => (
        <LegendItem key={s.name} color={strategyColor(s.slot)} label={`${s.name} (Strategy)`} />
      ))}
    </div>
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
