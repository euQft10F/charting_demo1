import { SelectField } from '@/components/select-field'
import { SelectItem } from '@/components/ui/select'

interface ReferenceFieldProps {
  benchmark: string
  strategies: string[]
  /** The Strategy chosen as the Reference, or null for the Benchmark. */
  value: string | null
  onChange: (reference: string | null) => void
  disabled?: boolean
}

/** Select items can't have an empty value, so the Benchmark travels as this stand-in. */
const BENCHMARK = '__benchmark__'

/** Picks the Reference the Cumulative Differences are measured against: the Benchmark or a Strategy. */
export function ReferenceField({ benchmark, strategies, value, onChange, disabled }: ReferenceFieldProps) {
  return (
    <SelectField
      label="Difference vs"
      className="w-56"
      value={value ?? BENCHMARK}
      onValueChange={(v) => onChange(v === BENCHMARK ? null : v)}
      disabled={disabled}
    >
      <SelectItem value={BENCHMARK}>{benchmark} (Benchmark)</SelectItem>
      {strategies.map((s) => (
        <SelectItem key={s} value={s}>
          {s}
        </SelectItem>
      ))}
    </SelectField>
  )
}
