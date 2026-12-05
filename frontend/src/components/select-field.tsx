import { useId, type ReactNode } from 'react'

import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectTrigger, SelectValue } from '@/components/ui/select'

interface SelectFieldProps {
  label: string
  value: string
  onValueChange: (value: string) => void
  /** The `SelectItem`s to choose from; Radix does not allow one an empty value. */
  children: ReactNode
  className?: string
  disabled?: boolean
  error?: { message?: string }
}

/** A labelled single-choice dropdown. */
export function SelectField({
  label,
  value,
  onValueChange,
  children,
  className,
  disabled,
  error,
}: SelectFieldProps) {
  const id = useId()
  return (
    <Field className={className} data-disabled={disabled} data-invalid={!!error}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select value={value} onValueChange={onValueChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
      <FieldError errors={[error]} />
    </Field>
  )
}
