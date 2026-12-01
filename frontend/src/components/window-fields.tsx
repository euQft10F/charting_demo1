import { useId } from 'react'
import { Controller, useController, useWatch, type Control, type FieldValues, type Path } from 'react-hook-form'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { SegmentedField } from '@/components/segmented-field'
import { StrategiesField } from '@/components/strategies-field'
import { chooseBenchmark, type IndexSelection, type StrategySlots } from '@/lib/strategies'
import { WINDOW_CHOICES } from '@/lib/window'
import type { WindowValues } from '@/lib/window-form'

interface WindowFieldsProps<T extends FieldValues & WindowValues> {
  control: Control<T>
  indices: string[]
  /**
   * Offer "None" for the Benchmark, which the form stores as an empty string, and let every Strategy
   * be deselected while a Benchmark is chosen.
   */
  optionalIndices?: boolean
}

/** Select items can't have an empty value, so a "None" Benchmark travels as this stand-in. */
const NONE = '__none__'

export function WindowFields<T extends FieldValues & WindowValues>({
  control,
  indices,
  optionalIndices = false,
}: WindowFieldsProps<T>) {
  const name = (n: keyof WindowValues) => n as Path<T>
  const preset = useWatch({ control, name: name('preset') })
  const benchmark = useController({ control, name: name('benchmark') })
  const strategies = useController({ control, name: name('strategies') })
  const selection: IndexSelection = {
    benchmark: benchmark.field.value as string,
    strategies: strategies.field.value as StrategySlots,
  }
  const id = useId()
  return (
    <div className="flex flex-wrap items-start gap-3">
      <Field className="w-44" data-invalid={benchmark.fieldState.invalid}>
        <FieldLabel htmlFor={`${id}-benchmark`}>Benchmark</FieldLabel>
        <Select
          value={selection.benchmark || NONE}
          onValueChange={(v) => {
            const next = chooseBenchmark(selection, v === NONE ? '' : v)
            benchmark.field.onChange(next.benchmark)
            strategies.field.onChange(next.strategies)
          }}
        >
          <SelectTrigger id={`${id}-benchmark`} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {optionalIndices && <SelectItem value={NONE}>None</SelectItem>}
            {indices.map((i) => (
              <SelectItem key={i} value={i}>
                {i}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError errors={[benchmark.fieldState.error]} />
      </Field>
      <Field className="w-56" data-invalid={strategies.fieldState.invalid}>
        <FieldLabel htmlFor={`${id}-strategies`}>Strategies</FieldLabel>
        <StrategiesField
          id={`${id}-strategies`}
          indices={indices.filter((i) => i !== selection.benchmark)}
          slots={selection.strategies}
          onChange={strategies.field.onChange}
          allowNone={optionalIndices && !!selection.benchmark}
          invalid={strategies.fieldState.invalid}
        />
        <FieldError errors={[strategies.fieldState.error]} />
      </Field>
      <Controller
        control={control}
        name={name('preset')}
        render={({ field }) => (
          <SegmentedField label="Window" options={WINDOW_CHOICES} value={field.value} onChange={field.onChange} />
        )}
      />
      {preset === 'Custom' &&
        (['start', 'end'] as const).map((bound) => (
          <Controller
            key={bound}
            control={control}
            name={name(bound)}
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
