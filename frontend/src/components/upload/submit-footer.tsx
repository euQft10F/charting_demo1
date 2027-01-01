import { useId } from 'react'

import { MessageText, UploadMessages } from '@/components/upload/upload-messages'
import { Button } from '@/components/ui/button'
import { CardFooter } from '@/components/ui/card'
import { Spinner } from '@/components/ui/spinner'
import type { UploadStatus } from '@/hooks/use-upload-draft'
import type { UploadDraft } from '@/lib/upload-draft'

interface SubmitFooterProps {
  draft: UploadDraft
  status: UploadStatus
  /** Files are being read. */
  isReading: boolean
  /** Why the last submission failed, or null. */
  submitError: string | null
  onLoadSample: () => void
  onSubmit: () => void
}

/** The card's footer: sample data to try, Submit, and beside them everything that still blocks it. */
export function SubmitFooter({ draft, status, isReading, submitError, onLoadSample, onSubmit }: SubmitFooterProps) {
  const reasonsId = useId()
  const isSubmitting = status === 'submitting'
  // Already announced beside the source or column they belong to, so only listed here.
  const placed = draft.sources.flatMap((source) => [
    ...source.errors.map((message) => ({ where: source.name, message })),
    ...source.columns.flatMap((column) =>
      column.errors.map((message) => ({ where: column.name || 'Unnamed column', message })),
    ),
  ])

  return (
    <CardFooter className="flex-wrap justify-between gap-3">
      <div id={reasonsId} className="min-w-0 flex-1 basis-64 text-sm">
        <UploadMessages
          tone="error"
          messages={submitError === null ? [] : [{ text: `Could not submit: ${submitError}` }]}
        />
        {isReading ? (
          <p className="text-muted-foreground">Reading files…</p>
        ) : draft.sources.length === 0 ? (
          <p className="text-muted-foreground">Add a file or paste a table to start.</p>
        ) : draft.canSubmit ? (
          <p className="text-muted-foreground">Ready to submit.</p>
        ) : (
          <>
            <p className="font-medium">Still to fix:</p>
            <UploadMessages tone="error" messages={draft.errors} />
            <ul className="flex flex-col gap-0.5 text-destructive">
              {placed.map(({ where, message }, i) => (
                <li
                  // Two columns can have the same name and problem.
                  // oxlint-disable-next-line react/no-array-index-key
                  key={i} // react-doctor-disable-line react-doctor/no-array-index-as-key
                >
                  {where}: <MessageText message={{ ...message, column: undefined }} />
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" disabled={status !== 'editing' || isReading} onClick={onLoadSample}>
          Load sample data
        </Button>
        <Button
          type="button"
          disabled={!draft.canSubmit || isReading || isSubmitting}
          aria-describedby={reasonsId}
          onClick={onSubmit}
        >
          {isSubmitting && <Spinner />}
          {isSubmitting ? 'Submitting…' : 'Submit'}
        </Button>
      </div>
    </CardFooter>
  )
}
