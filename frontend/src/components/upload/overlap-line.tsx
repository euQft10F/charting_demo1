import { UploadMessages } from '@/components/upload/upload-messages'
import type { UploadDraft } from '@/lib/upload-draft'

/** The dates all included columns share, with the warning when the overlap is partial. */
export function OverlapLine({ draft: { overlap, warnings } }: { draft: UploadDraft }) {
  if (!overlap && warnings.length === 0) return null
  return (
    <div className="flex flex-col gap-1 text-sm">
      {overlap && (
        <p>
          Dates shared by the included columns:{' '}
          <span className="font-medium tabular-nums">
            {overlap.start} to {overlap.end}
          </span>
        </p>
      )}
      <UploadMessages tone="warning" messages={warnings} />
    </div>
  )
}
