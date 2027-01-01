import { useRef } from 'react'
import { flushSync } from 'react-dom'

import { ColumnTable } from '@/components/upload/column-table'
import { DropZone } from '@/components/upload/drop-zone'
import { OverlapLine } from '@/components/upload/overlap-line'
import { PasteBox } from '@/components/upload/paste-box'
import { SourceRow } from '@/components/upload/source-row'
import { SubmitFooter } from '@/components/upload/submit-footer'
import { SuccessSummary } from '@/components/upload/success-summary'
import { UploadList } from '@/components/upload/upload-list'
import { UploadMessages } from '@/components/upload/upload-messages'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useFileDrop } from '@/hooks/use-file-drop'
import { useUploadDraft } from '@/hooks/use-upload-draft'
import type { IndexInfo } from '@/lib/api'
import { toUploadedIndices } from '@/lib/upload-draft'
import type { UploadRoles } from '@/lib/window-selection'

interface UploaderCardProps {
  /** Every Index there is, which an upload is checked against. */
  indices: IndexInfo[]
  /** Puts an upload's Indices into their roles in every chart. */
  onShowInCharts: (upload: UploadRoles) => void
}

/** Uploading Indices of one's own: adding data, the sources and the columns, all visible at once. */
export function UploaderCard({ indices, onShowInCharts }: UploaderCardProps) {
  const names = indices.map((i) => i.name)
  const upload = useUploadDraft(indices)
  const { draft, status, isReading } = upload
  const isEditing = status === 'editing'
  const content = useRef<HTMLFieldSetElement>(null)
  const sourcesHeading = useRef<HTMLHeadingElement>(null)

  const addFiles = (files: File[]) => void upload.addFiles(files)
  // Files can be dropped anywhere on the card, not just on the drop zone.
  const { isFileOver, dropProps } = useFileDrop(isEditing ? addFiles : null)

  /** Moves the focus after a change that takes away the button that had it. */
  const refocus = (change: () => void) => {
    flushSync(change)
    if (sourcesHeading.current) sourcesHeading.current.focus({ preventScroll: true })
    else content.current?.focus()
  }

  return (
    <Card {...dropProps}>
      <CardHeader>
        <CardTitle>Upload Indices</CardTitle>
        <CardDescription>
          Bring in your own daily Levels as a Benchmark or Strategies, from CSV files or a pasted table with the dates
          in the first column.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <UploadList uploads={indices.filter((i) => i.uploaded)} />
      </CardContent>
      {status === 'submitted' ? (
        <CardContent>
          <SuccessSummary
            indices={toUploadedIndices(draft)}
            listedNames={names}
            onShowInCharts={onShowInCharts}
            onUploadMore={() => refocus(upload.reset)}
          />
        </CardContent>
      ) : (
        <>
          <CardContent className="@container">
            <fieldset
              ref={content}
              tabIndex={-1}
              disabled={!isEditing}
              className="flex min-w-0 flex-col gap-6 outline-none"
            >
              <legend className="sr-only">Data to upload</legend>
              <div className="flex flex-col gap-2">
                <div className="grid gap-4 @2xl:grid-cols-[3fr_2fr]">
                  <DropZone sourceCount={draft.sources.length} isFileOver={isFileOver} onSelect={addFiles} />
                  <PasteBox onAdd={upload.addPaste} />
                </div>
                <UploadMessages tone="error" messages={upload.fileErrors} />
              </div>
              {draft.sources.length > 0 && (
                <>
                  <section className="flex flex-col gap-2">
                    <h3 ref={sourcesHeading} tabIndex={-1} className="font-medium outline-none">
                      Sources
                    </h3>
                    {draft.sources.map((source) => (
                      <SourceRow
                        key={source.id}
                        source={source}
                        onRemove={() => refocus(() => upload.removeSource(source.id))}
                        onDateOrderChange={(order) => upload.setDateOrder(source.id, order)}
                      />
                    ))}
                  </section>
                  <section className="flex flex-col gap-2">
                    <h3 className="font-medium">Columns</h3>
                    <ColumnTable draft={draft} onRename={upload.renameColumn} onRoleChange={upload.setRole} />
                    <OverlapLine draft={draft} />
                  </section>
                </>
              )}
            </fieldset>
          </CardContent>
          <SubmitFooter
            draft={draft}
            status={status}
            isReading={isReading}
            submitError={upload.submitError}
            onLoadSample={() => void upload.loadSample()}
            onSubmit={upload.submit}
          />
        </>
      )}
    </Card>
  )
}
