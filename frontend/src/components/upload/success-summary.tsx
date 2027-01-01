import { useEffect, useRef, useState } from 'react'

import { ROLE_LABELS } from '@/components/upload/role-labels'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { countOf } from '@/lib/format'
import type { UploadedIndex } from '@/lib/upload-draft'

interface SuccessSummaryProps {
  indices: UploadedIndex[]
  /** The names of the Indices there are now; one deleted since can't be shown. */
  listedNames: string[]
  /** Puts those still there into their roles in every chart. */
  onShowInCharts: (indices: UploadedIndex[]) => void
  /** Starts again with an empty card. */
  onUploadMore: () => void
}

/** What was stored, after submitting. Takes the focus, as the button that had it is gone. */
export function SuccessSummary({ indices, listedNames, onShowInCharts, onUploadMore }: SuccessSummaryProps) {
  const showable = indices.filter((i) => listedNames.includes(i.name))
  const heading = useRef<HTMLHeadingElement>(null)
  // The charts are further up the page, so say that pressing the button did something.
  const [isShown, setShown] = useState(false)
  useEffect(() => heading.current?.focus(), [])

  return (
    <div className="flex flex-col items-start gap-3">
      <div>
        <h3 ref={heading} tabIndex={-1} className="font-medium outline-none">
          Upload accepted: {countOf(indices.length, 'Index', 'Indices')}
        </h3>
        <p className="text-sm text-muted-foreground">
          You can now choose them as a Benchmark or Strategies in any chart.
        </p>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Dates</TableHead>
            <TableHead className="text-right">Rows</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {indices.map(({ name, role, levels }) => (
            <TableRow key={name}>
              <TableCell className="font-medium">{name}</TableCell>
              <TableCell>
                <Badge variant={role === 'benchmark' ? 'secondary' : 'outline'}>{ROLE_LABELS[role]}</Badge>
              </TableCell>
              <TableCell className="tabular-nums">
                {levels[0]?.date} to {levels[levels.length - 1]?.date}
              </TableCell>
              <TableCell className="text-right tabular-nums">{levels.length.toLocaleString('en')}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={showable.length === 0}
          onClick={() => {
            onShowInCharts(showable)
            setShown(true)
          }}
        >
          Show in charts
        </Button>
        <Button type="button" variant="outline" onClick={onUploadMore}>
          Upload more
        </Button>
        <p role="status" className="text-sm text-muted-foreground">
          {isShown && 'Shown in all charts.'}
        </p>
      </div>
    </div>
  )
}
