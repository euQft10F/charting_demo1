import { useId } from 'react'

import { Field, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
  const id = useId()
  return (
    <Field className="w-56" data-disabled={disabled}>
      <FieldLabel htmlFor={id}>Difference vs</FieldLabel>
      <Select
        value={value ?? BENCHMARK}
        onValueChange={(v) => onChange(v === BENCHMARK ? null : v)}
        disabled={disabled}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={BENCHMARK}>{benchmark} (Benchmark)</SelectItem>
          {strategies.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  )
}
