import type { IndexInfo } from '@/lib/api'
import type { AxisSide } from '@/lib/axis-side'

/** What every chart card takes from the page. */
export interface CardProps {
  /** The Indices on offer, each with the dates it covers. */
  indices: IndexInfo[]
  /** The shared Axis Side: where the chart's main value axis sits. */
  axisSide: AxisSide
}
