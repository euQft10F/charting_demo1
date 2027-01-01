import { capitalise } from '@/lib/format'
import type { UploadMessage } from '@/lib/upload-draft'
import { cn } from '@/lib/utils'

const TONES = {
  error: 'text-destructive',
  warning: 'text-amber-700',
  note: 'text-muted-foreground',
}

interface UploadMessagesProps {
  tone: keyof typeof TONES
  messages: UploadMessage[]
  /** For the `aria-describedby` of the control the messages are about. */
  id?: string
  /** Read out when they appear, as errors always are. */
  isAnnounced?: boolean
}

/** Problems or remarks, each with its row and column where it has one. */
export function UploadMessages({ tone, messages, id, isAnnounced = tone === 'error' }: UploadMessagesProps) {
  if (messages.length === 0) return null
  return (
    <div id={id} role={isAnnounced ? 'alert' : undefined} className={cn('text-sm', TONES[tone])}>
      <ul className="flex flex-col gap-0.5">
        {messages.map((message, i) => (
          <li key={i}>
            {tone === 'warning' && <span className="font-medium">Warning: </span>}
            <MessageText message={message} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A message with its place in the source in front. */
export function MessageText({ message: { text, row, column } }: { message: UploadMessage }) {
  const place = [row !== undefined && `row ${row}`, column !== undefined && `column “${column}”`]
    .filter(Boolean)
    .join(', ')
  return (
    <>
      {place && <span className="font-medium">{capitalise(place)}: </span>}
      {text}
    </>
  )
}
