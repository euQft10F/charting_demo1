import { useId } from 'react'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SelectItem } from '@/components/ui/select'
import { SegmentedField } from '@/components/segmented-field'
import { SelectField } from '@/components/select-field'
import { StrategiesField } from '@/components/strategies-field'
import type { IndexInfo } from '@/lib/api'
import { chooseBenchmark, selectedNames } from '@/lib/strategies'
import {
  availableRange,
  customWindowErrors,
  listedSpan,
  WINDOW_CHOICES,
  type DateRange,
  type WindowChoice,
} from '@/lib/window'
import type { WindowSelection } from '@/lib/window-selection'

interface WindowFieldsProps {
  value: WindowSelection
  onChange: (selection: WindowSelection) => void
  /** The Indices on offer. The dates of the selected ones bound a Custom Window. */
  indices: IndexInfo[]
  /** Offer "None" for the Benchmark, which the selection holds as an empty string. */
  optionalBenchmark?: boolean
}

/** Select items can't have an empty value, so a "None" Benchmark travels as this stand-in. */
const NONE = '__none__'

export function WindowFields({ value, onChange, indices, optionalBenchmark = false }: WindowFieldsProps) {
  const id = useId()
  const names = indices.map((i) => i.name)
  const selected = selectedNames(value)

  /**
   * Chosen for the first time, a Custom Window starts as the whole of the selection's history. Choosing
   * it again starts from the dates it last had.
   */
  const choosePreset = (preset: WindowChoice['preset']) => {
    let { start, end } = value.window
    // In date order even when the selected Indices have no Shared Days.
    if (preset === 'Custom' && start === '') {
      const span = listedSpan(indices, selected)
      ;[start, end] = span.start <= span.end ? [span.start, span.end] : [span.end, span.start]
    }
    onChange({ ...value, window: { preset, start, end }, typed: { start, end } })
  }
  return (
    <div className="flex flex-wrap items-start gap-3">
      <SelectField
        label="Benchmark"
        className="w-44"
        value={value.benchmark === '' ? NONE : value.benchmark}
        onValueChange={(v) => {
          const next = chooseBenchmark(value, v === NONE ? '' : v)
          if (next) onChange({ ...value, ...next })
        }}
      >
        {optionalBenchmark && <SelectItem value={NONE}>None</SelectItem>}
        {names.map((i) => (
          // Disabled when choosing it would leave no Strategy.
          <SelectItem key={i} value={i} disabled={!chooseBenchmark(value, i)}>
            {i}
          </SelectItem>
        ))}
      </SelectField>
      <Field className="w-56">
        <FieldLabel htmlFor={`${id}-strategies`}>Strategies</FieldLabel>
        <StrategiesField
          id={`${id}-strategies`}
          indices={names.filter((i) => i !== value.benchmark)}
          slots={value.strategies}
          onChange={(strategies) => onChange({ ...value, strategies })}
        />
      </Field>
      <SegmentedField
        label="Window"
        options={WINDOW_CHOICES}
        value={value.window.preset}
        onChange={choosePreset}
      />
      {value.window.preset === 'Custom' && (
        <CustomWindowFields
          value={value.typed}
          available={availableRange(indices, selected)}
          onChange={(typed) => onChange({ ...value, typed })}
        />
      )}
    </div>
  )
}

interface CustomWindowFieldsProps {
  /** The dates as typed. */
  value: DateRange
  /** The history of the selected Indices; null when it is empty. */
  available: DateRange | null
  onChange: (typed: DateRange) => void
}

/** The From and To dates of a Custom Window, and why they can't be used. */
function CustomWindowFields({ value, available, onChange }: CustomWindowFieldsProps) {
  const id = useId()
  const errors = customWindowErrors(value, available)
  return (['start', 'end'] as const).map((bound) => (
    <Field key={bound} className="w-40" data-invalid={errors[bound] !== undefined}>
      <FieldLabel htmlFor={`${id}-${bound}`}>{bound === 'start' ? 'From' : 'To'}</FieldLabel>
      <Input
        id={`${id}-${bound}`}
        type="date"
        aria-invalid={errors[bound] !== undefined}
        value={value[bound]}
        onChange={(e) => onChange({ ...value, [bound]: e.target.value })}
      />
      <FieldError errors={[errors[bound] === undefined ? undefined : { message: errors[bound] }]} />
    </Field>
  ))
}
