import type { IChartApi } from 'lightweight-charts'
import { useEffect, type RefObject } from 'react'

import { required } from '@/lib/required'

/**
 * Refits the time axis only when the days on show change: not on Rebase, nor when the same days are
 * cut afresh, as they are when the list of Indices is reloaded. Call it after the effects that set
 * the data.
 */
// The React Compiler takes a parameter for a ref by its `Ref` ending; without it, it reads
// `current` while rendering, before the chart is made.
export function useFitOnNewDays(handlesRef: RefObject<{ chart: IChartApi } | null>, dates: string[]) {
  const firstDate = dates[0]
  const lastDate = dates.at(-1)
  useEffect(() => {
    required(handlesRef.current).chart.timeScale().fitContent()
  }, [handlesRef, firstDate, lastDate, dates.length])
}
