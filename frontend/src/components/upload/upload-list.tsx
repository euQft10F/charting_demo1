import { Trash2Icon } from 'lucide-react'
import { useId, useRef, useState } from 'react'

import { UploadMessages } from '@/components/upload/upload-messages'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import type { IndexInfo } from '@/lib/api'
import { useDeleteIndex } from '@/lib/queries'

/** The uploaded Indices there are, each with its dates and a button to delete it. */
export function UploadList({ uploads }: { uploads: IndexInfo[] }) {
  const headingId = useId()
  const section = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const deletion = useDeleteIndex()
  const [deleted, setDeleted] = useState<string | null>(null)

  const remove = (name: string) => {
    // One at a time; the buttons stay focusable meanwhile.
    if (deletion.isPending) return
    setDeleted(null)
    deletion.mutate(name, {
      onSuccess: () => {
        setDeleted(name)
        // The button that had the focus is gone; leave it alone if it has moved elsewhere.
        const focused = document.activeElement
        if (focused === document.body || section.current?.contains(focused)) {
          heading.current?.focus({ preventScroll: true })
        }
      },
    })
  }

  return (
    <section ref={section} aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 ref={heading} id={headingId} tabIndex={-1} className="font-medium outline-none">
        Your uploads
      </h3>
      {uploads.length === 0 ? (
        <p className="text-muted-foreground">None yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {uploads.map(({ name, start, end }) => {
            const isDeleting = deletion.isPending && deletion.variables === name
            return (
              <li key={name} className="flex items-center gap-3 py-1 pr-1 pl-3">
                <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
                <span className="text-muted-foreground tabular-nums">
                  {start} to {end}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete ${name}`}
                  aria-disabled={deletion.isPending}
                  className="aria-disabled:opacity-50"
                  onClick={() => remove(name)}
                >
                  {isDeleting ? <Spinner /> : <Trash2Icon />}
                </Button>
              </li>
            )
          })}
        </ul>
      )}
      <UploadMessages
        tone="error"
        messages={
          deletion.error ? [{ text: `Could not delete “${deletion.variables}”: ${deletion.error.message}` }] : []
        }
      />
      {/* Always here, so that a screen reader hears what is put in it. */}
      <p role="status" className="text-muted-foreground empty:sr-only">
        {/* Not once another upload has taken the name. */}
        {deleted !== null && !uploads.some((u) => u.name === deleted) && `Deleted “${deleted}”.`}
      </p>
    </section>
  )
}
