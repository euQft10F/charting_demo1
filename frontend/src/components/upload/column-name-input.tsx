import { useId } from 'react'

import { Input } from '@/components/ui/input'
import type { UploadColumn } from '@/lib/upload-draft'

interface ColumnNameInputProps {
  column: UploadColumn
  onRename: (name: string) => void
  /** The id of the column's messages, if they are shown. */
  describedBy?: string
}

/** The editable name of a column, with a hint while the name is a made-up one. */
export function ColumnNameInput({ column, onRename, describedBy }: ColumnNameInputProps) {
  const hintId = useId()
  const describedByIds = [column.isNameDefaulted && hintId, describedBy].filter(Boolean).join(' ')
  return (
    <div className="flex flex-col gap-1">
      <Input
        value={column.name}
        onChange={(e) => onRename(e.target.value)}
        aria-label="Column name"
        aria-describedby={describedByIds || undefined}
      />
      {column.isNameDefaulted && (
        <p id={hintId} className="text-xs text-muted-foreground">
          This column had no name. Consider changing this one.
        </p>
      )}
    </div>
  )
}
