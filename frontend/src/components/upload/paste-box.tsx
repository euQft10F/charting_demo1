import { useId, useState, type ChangeEvent } from 'react'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Textarea } from '@/components/ui/textarea'

interface PasteBoxProps {
  /** Adds the text; gives why it could not be read, or null once added. */
  onAdd: (text: string) => string | null
}

/**
 * A box for a table copied from elsewhere. A paste is read at once; typed text waits for Add. The box
 * empties once its text is added, and otherwise keeps it with the error beneath.
 */
export function PasteBox({ onAdd }: PasteBoxProps) {
  const id = useId()
  const errorId = `${id}-error`
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  const read = (value: string) => {
    const problem = onAdd(value)
    setText(problem === null ? '' : value)
    setError(problem)
  }

  const change = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const { value } = e.target
    if ('inputType' in e.nativeEvent && e.nativeEvent.inputType === 'insertFromPaste') {
      read(value)
    } else {
      setText(value)
      setError(null)
    }
  }

  return (
    <Field data-invalid={error !== null}>
      <FieldLabel htmlFor={id}>Or paste a table</FieldLabel>
      <Textarea
        id={id}
        value={text}
        onChange={change}
        placeholder="Paste a table from Excel or a web page, dates first"
        spellCheck={false}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        className="max-h-64 min-h-36 flex-1 font-mono"
      />
      <FieldError id={errorId}>{error}</FieldError>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-auto! self-end"
        disabled={text.trim() === ''}
        onClick={() => read(text)}
      >
        Add
      </Button>
    </Field>
  )
}
