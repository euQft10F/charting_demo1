import { useId } from 'react'
import { Controller, useController, type Control } from 'react-hook-form'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { SelectItem } from '@/components/ui/select'
import { SegmentedField } from '@/components/segmented-field'
import { SelectField } from '@/components/select-field'
import { StrategiesField } from '@/components/strategies-field'
import { chooseBenchmark, type IndexSelection } from '@/lib/strategies'
import { WINDOW_CHOICES } from '@/lib/window'
import type { WindowValues } from '@/lib/window-form'

interface WindowFieldsProps {
  control: Control<WindowValues>
  indices: string[]
  /** Offer "None" for the Benchmark, which the form stores as an empty string. */
  optionalBenchmark?: boolean
}

/** Select items can't have an empty value, so a "None" Benchmark travels as this stand-in. */
const NONE = '__none__'

export function WindowFields({ control, indices, optionalBenchmark = false }: WindowFieldsProps) {
  const benchmark = useController({ control, name: 'benchmark' })
  const strategies = useController({ control, name: 'strategies' })
  const preset = useController({ control, name: 'preset' })
  const selection: IndexSelection = {
    benchmark: benchmark.field.value,
    strategies: strategies.field.value,
  }
  const id = useId()
  return (
    <div className="flex flex-wrap items-start gap-3">
      <SelectField
        label="Benchmark"
        className="w-44"
        value={selection.benchmark || NONE}
        onValueChange={(v) => {
          const next = chooseBenchmark(selection, v === NONE ? '' : v)
          benchmark.field.onChange(next.benchmark)
          strategies.field.onChange(next.strategies)
        }}
        error={benchmark.fieldState.error}
      >
        {optionalBenchmark && <SelectItem value={NONE}>None</SelectItem>}
        {indices.map((i) => (
          <SelectItem key={i} value={i}>
            {i}
          </SelectItem>
        ))}
      </SelectField>
      <Field className="w-56" data-invalid={strategies.fieldState.invalid}>
        <FieldLabel htmlFor={`${id}-strategies`}>Strategies</FieldLabel>
        <StrategiesField
          id={`${id}-strategies`}
          indices={indices.filter((i) => i !== selection.benchmark)}
          slots={selection.strategies}
          onChange={strategies.field.onChange}
          invalid={strategies.fieldState.invalid}
        />
        <FieldError errors={[strategies.fieldState.error]} />
      </Field>
      <SegmentedField
        label="Window"
        options={WINDOW_CHOICES}
        value={preset.field.value}
        onChange={preset.field.onChange}
      />
      {preset.field.value === 'Custom' &&
        (['start', 'end'] as const).map((bound) => (
          <Controller
            key={bound}
            control={control}
            name={bound}
            render={({ field, fieldState }) => (
              <Field className="w-40" data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={`${id}-${bound}`}>
                  {bound === 'start' ? 'From' : 'To'}
                </FieldLabel>
                <Input
                  id={`${id}-${bound}`}
                  type="date"
                  aria-invalid={fieldState.invalid}
                  {...field}
                />
                <FieldError errors={[fieldState.error]} />
              </Field>
            )}
          />
        ))}
    </div>
  )
}
