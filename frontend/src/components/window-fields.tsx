import { useEffect, useEffectEvent, useId, useState } from 'react'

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

  /** Chosen for the first time, a Custom Window starts as the whole of the selection's history. */
  const choosePreset = (preset: WindowChoice['preset']) => {
    if (preset !== 'Custom' || value.window.start) return onChange({ ...value, window: { ...value.window, preset } })
    // In date order even when the selected Indices don't overlap.
    const [start, end] = Object.values(listedSpan(indices, selected)).sort()
    onChange({ ...value, window: { preset, start, end } })
  }
  return (
    <div className="flex flex-wrap items-start gap-3">
      <SelectField
        label="Benchmark"
        className="w-44"
        value={value.benchmark || NONE}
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
          value={value.window}
          available={availableRange(indices, selected)}
          onChange={(dates) => onChange({ ...value, window: { preset: 'Custom', ...dates } })}
        />
      )}
    </div>
  )
}

interface CustomWindowFieldsProps {
  value: DateRange
  /** The history of the selected Indices; null when they don't overlap. */
  available: DateRange | null
  /** Called only with dates that can be used. */
  onChange: (dates: DateRange) => void
}

/**
 * The From and To dates of a Custom Window. Holds the dates as typed and shows why they can't be used;
 * the chart keeps the last valid Custom Window until they can, be it after typing or after the
 * selection, and with it the available history, has changed.
 */
function CustomWindowFields({ value, available, onChange }: CustomWindowFieldsProps) {
  const id = useId()
  const [draft, setDraft] = useState<DateRange>({ start: value.start, end: value.end })
  const errors = customWindowErrors(draft, available)

  const applyIfUsable = useEffectEvent(() => {
    const isNew = draft.start !== value.start || draft.end !== value.end
    if (isNew && Object.keys(errors).length === 0) onChange(draft)
  })
  useEffect(() => applyIfUsable(), [available?.start, available?.end])
  return (['start', 'end'] as const).map((bound) => (
    <Field key={bound} className="w-40" data-invalid={!!errors[bound]}>
      <FieldLabel htmlFor={`${id}-${bound}`}>{bound === 'start' ? 'From' : 'To'}</FieldLabel>
      <Input
        id={`${id}-${bound}`}
        type="date"
        aria-invalid={!!errors[bound]}
        value={draft[bound]}
        onChange={(e) => {
          const next = { ...draft, [bound]: e.target.value }
          setDraft(next)
          if (Object.keys(customWindowErrors(next, available)).length === 0) onChange(next)
        }}
      />
      <FieldError errors={[errors[bound] ? { message: errors[bound] } : undefined]} />
    </Field>
  ))
}
