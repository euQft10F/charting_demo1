import { UploadIcon } from 'lucide-react'
import { useRef, type ChangeEvent } from 'react'

import { Button } from '@/components/ui/button'
import type { FileReceiver } from '@/hooks/use-file-drop'
import { MAX_SOURCES, SOURCE_SIZE_LIMIT } from '@/lib/upload-draft'
import { FILE_EXTENSIONS } from '@/lib/upload-files'
import { cn } from '@/lib/utils'

const TITLE = 'Drop CSV files here'

interface DropZoneProps {
  /** How many sources the draft already has. */
  sourceCount: number
  /** Whether to light up, as files are being dragged over the area around it that takes them. */
  isFileOver: boolean
  /** Takes the files chosen in the dialog. */
  onSelect: FileReceiver
}

/** A dashed box inviting files, with a button for the file dialog. Drops are taken by the larger area around it. */
export function DropZone({ sourceCount, isFileOver, onSelect }: DropZoneProps) {
  const input = useRef<HTMLInputElement>(null)

  const select = (e: ChangeEvent<HTMLInputElement>) => {
    const chosen = [...(e.target.files ?? [])]
    // Cleared so that choosing the same file again, once corrected, still counts as a change.
    e.target.value = ''
    if (chosen.length > 0) onSelect(chosen)
  }

  return (
    <div
      role="group"
      aria-label={TITLE}
      className={cn(
        'flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-4 text-center transition-colors',
        isFileOver && 'border-primary bg-primary/5',
      )}
    >
      <input
        ref={input}
        type="file"
        multiple
        accept={FILE_EXTENSIONS.join(',')}
        onChange={select}
        hidden
        aria-label={TITLE}
      />
      <div aria-hidden className="mb-1 flex size-10 items-center justify-center rounded-full border">
        <UploadIcon className="size-4 opacity-60" />
      </div>
      <p className="text-sm font-medium">{TITLE}</p>
      <p className="text-xs text-muted-foreground">
        CSV, TXT or TSV, up to {SOURCE_SIZE_LIMIT} each. {sourceCount} of {MAX_SOURCES} sources used.
      </p>
      <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => input.current?.click()}>
        <UploadIcon aria-hidden />
        Select files
      </Button>
    </div>
  )
}
