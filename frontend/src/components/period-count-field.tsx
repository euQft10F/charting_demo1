import { SelectField } from '@/components/select-field'
import { SelectItem } from '@/components/ui/select'

/** How many of the Benchmark's deepest Drawdown Periods a chart can show. */
const PERIOD_COUNTS = Array.from({ length: 10 }, (_, i) => i + 1)
export const DEFAULT_PERIOD_COUNT = 2

interface PeriodCountFieldProps {
  value: number
  onChange: (count: number) => void
}

/** A picker for the number of Drawdown Periods, from 1 to 10. */
export function PeriodCountField({ value, onChange }: PeriodCountFieldProps) {
  return (
    <SelectField
      label="Periods shown"
      className="w-28"
      value={String(value)}
      onValueChange={(v) => onChange(Number(v))}
    >
      {PERIOD_COUNTS.map((n) => (
        <SelectItem key={n} value={String(n)}>
          {n}
        </SelectItem>
      ))}
    </SelectField>
  )
}
