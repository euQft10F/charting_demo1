import { Sparkline } from '@/components/upload/sparkline'
import { countOf } from '@/lib/format'
import { required } from '@/lib/required'
import type { UploadColumn } from '@/lib/upload-draft'
import { cn } from '@/lib/utils'

/** Two decimals, or four significant digits below 1, so that a tiny Level doesn't read as 0. */
const formatLevel = (value: number) =>
  value.toLocaleString('en', Math.abs(value) < 1 ? { maximumSignificantDigits: 4 } : { maximumFractionDigits: 2 })

/** A column at a glance, to confirm it was read correctly: sparkline, dates, row count, first and last Level. Faded when excluded. */
export function ColumnStats({ column: { levels, role } }: { column: UploadColumn }) {
  if (levels.length === 0) return <p className="text-xs text-muted-foreground">No Levels could be read.</p>
  const first = levels[0]
  const last = required(levels.at(-1))
  return (
    <div className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', role === 'excluded' && 'opacity-60')}>
      <Sparkline levels={levels} />
      <div className="text-xs text-muted-foreground tabular-nums">
        <p>
          {first.date} to {last.date}, {countOf(levels.length, 'row', 'rows')}
        </p>
        <p>
          First Level {formatLevel(first.value)}, last {formatLevel(last.value)}
        </p>
      </div>
    </div>
  )
}
