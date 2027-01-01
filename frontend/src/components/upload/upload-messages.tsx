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
  /** Read out when they appear, as errors always are. */
  isAnnounced?: boolean
}

/** Problems or remarks, each with its row and column where it has one. */
export function UploadMessages({ tone, messages, isAnnounced }: UploadMessagesProps) {
  if (messages.length === 0) return null
  // Not a default parameter: the React Compiler can't compile one that reads another parameter.
  const isAlert = isAnnounced ?? tone === 'error'
  return (
    <div role={isAlert ? 'alert' : undefined} className={cn('text-sm', TONES[tone])}>
      <ul className="flex flex-col gap-0.5">
        {messages.map((message, i) => (
          <li
            // The same message can come twice, such as for a file added twice.
            // oxlint-disable-next-line react/no-array-index-key
            key={i} // react-doctor-disable-line react-doctor/no-array-index-as-key
          >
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
