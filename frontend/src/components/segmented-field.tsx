import { Field, FieldLabel } from '@/components/ui/field'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { capitalise } from '@/lib/format'

interface SegmentedFieldProps<T extends string> {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
}

/** A labelled single-choice toggle group; the chosen option can't be deselected. */
export function SegmentedField<T extends string>({ label, options, value, onChange }: SegmentedFieldProps<T>) {
  return (
    <Field className="w-auto">
      <FieldLabel>{label}</FieldLabel>
      <ToggleGroup
        type="single"
        variant="outline"
        size="sm"
        spacing={0}
        value={value}
        onValueChange={(v) => {
          // Empty when the chosen option is pressed again.
          const chosen = options.find((option) => option === v)
          if (chosen !== undefined) onChange(chosen)
        }}
      >
        {options.map((option) => (
          <ToggleGroupItem
            key={option}
            value={option}
            className="data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            {capitalise(option)}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Field>
  )
}
