import type { DatedLevel } from '@/lib/upload-draft'

const WIDTH = 120
const HEIGHT = 28
const MARGIN = 2
const MAX_SLICES = WIDTH / 2

/** At most two values per slice of the history, its lowest and highest, so that a lone spike still shows. */
function thin(values: number[]): number[] {
  if (values.length <= MAX_SLICES * 2) return values
  return Array.from({ length: MAX_SLICES }, (_, i) => {
    const start = Math.floor((i * values.length) / MAX_SLICES)
    const end = Math.floor(((i + 1) * values.length) / MAX_SLICES)
    let low = start
    let high = start
    for (let j = start + 1; j < end; j++) {
      if (values[j] < values[low]) low = j
      if (values[j] > values[high]) high = j
    }
    return [values[Math.min(low, high)], values[Math.max(low, high)]]
  }).flat()
}

/** The shape of a column's Levels, in the text colour. Decorative: the figures beside it say the rest. */
export function Sparkline({ levels }: { levels: DatedLevel[] }) {
  const values = thin(levels.map((l) => l.value))
  if (values.length < 2) return null
  const low = Math.min(...values)
  const spread = Math.max(...values) - low
  const points = values.map((value, i) => {
    const x = MARGIN + (i / (values.length - 1)) * (WIDTH - 2 * MARGIN)
    // A flat line runs through the middle.
    const height = spread === 0 ? 0.5 : (value - low) / spread
    const y = HEIGHT - MARGIN - height * (HEIGHT - 2 * MARGIN)
    return `${x.toFixed(1)},${y.toFixed(1)}`
  })
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className="h-7 w-30 shrink-0"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinejoin="round"
    >
      <polyline points={points.join(' ')} />
    </svg>
  )
}
