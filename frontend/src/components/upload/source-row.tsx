import { ChevronDownIcon, ClipboardIcon, FileTextIcon, XIcon } from 'lucide-react'

import { UploadMessages } from '@/components/upload/upload-messages'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { countOf } from '@/lib/format'
import type { DateOrder, UploadSource } from '@/lib/upload-draft'

interface SourceRowProps {
  source: UploadSource
  onRemove: () => void
  onDateOrderChange: (order: DateOrder) => void
}

/** A file or paste: what was read from it, its first rows on request, and its own messages. */
export function SourceRow({ source, onRemove, onDateOrderChange }: SourceRowProps) {
  const Icon = source.kind === 'file' ? FileTextIcon : ClipboardIcon
  const otherOrder: DateOrder = source.dateOrder === 'day-first' ? 'month-first' : 'day-first'

  return (
    <Collapsible className="flex flex-col gap-2 rounded-lg bg-muted p-2">
      <div className="flex items-center gap-2">
        <Icon aria-hidden className="size-4 shrink-0 opacity-60" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium" title={source.name}>
            {source.name}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatBytes(source.size)}, {countOf(source.rowCount, 'row', 'rows')},{' '}
            {countOf(source.columns.length, 'column', 'columns')}
          </p>
        </div>
        <CollapsibleTrigger asChild>
          <Button type="button" variant="ghost" size="sm" aria-label={`First rows of ${source.name}`}>
            First rows
            <ChevronDownIcon aria-hidden className="transition-transform group-aria-expanded/button:rotate-180" />
          </Button>
        </CollapsibleTrigger>
        <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${source.name}`} onClick={onRemove}>
          <XIcon aria-hidden />
        </Button>
      </div>
      <CollapsibleContent className="rounded-md bg-card">
        <PreviewTable source={source} />
      </CollapsibleContent>
      {source.isDateOrderAmbiguous && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span>
            Dates such as {source.previewRows[0]?.[0]} are read {source.dateOrder}.
          </span>
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-label={`Read the dates of ${source.name} ${otherOrder}`}
            onClick={() => onDateOrderChange(otherOrder)}
          >
            Read {otherOrder}
          </Button>
        </div>
      )}
      <UploadMessages tone="error" messages={source.errors} />
      {/* Announced, as they can be why a column was excluded or its numbers are wrong. */}
      <UploadMessages tone="warning" isAnnounced messages={source.warnings} />
      <UploadMessages tone="note" messages={source.notes} />
    </Collapsible>
  )
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

/** The first data rows as written, for comparing with the original. */
function PreviewTable({ source: { name, header, previewRows } }: { source: UploadSource }) {
  return (
    <Table aria-label={`First rows of ${name}, as written`} className="text-xs">
      {header && (
        <TableHeader>
          <TableRow>
            {header.map((cell, i) => (
              <TableHead
                // The preview never changes order, and its cells may repeat.
                // oxlint-disable-next-line react/no-array-index-key
                key={i} // react-doctor-disable-line react-doctor/no-array-index-as-key
                className="h-8"
              >
                {cell}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
      )}
      <TableBody>
        {previewRows.map((row, i) => (
          <TableRow
            // The preview never changes order, and its cells may repeat.
            // oxlint-disable-next-line react/no-array-index-key
            key={i} // react-doctor-disable-line react-doctor/no-array-index-as-key
          >
            {row.map((cell, j) => (
              <TableCell
                // The preview never changes order, and its cells may repeat.
                // oxlint-disable-next-line react/no-array-index-key
                key={j} // react-doctor-disable-line react-doctor/no-array-index-as-key
                className="py-1 tabular-nums">
                {cell}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}
