export const NOT_ENOUGH_DATA = 'Not enough data in this Window.'

/** Why a time-series chart is empty: its Window holds fewer than two days. Undefined while loading. */
export function tooFewDays(dates: string[] | undefined) {
  return dates && dates.length < 2 ? NOT_ENOUGH_DATA : undefined
}
