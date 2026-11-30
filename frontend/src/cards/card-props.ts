import type { IndicesResponse } from '@/lib/api'
import type { AxisSide } from '@/lib/axis-side'

/** What every chart card takes from the page. */
export interface CardProps {
  /** The Indices on offer and the dates their history covers. */
  history: IndicesResponse
  /** The shared Axis Side: where the chart's main value axis sits. */
  axisSide: AxisSide
}
