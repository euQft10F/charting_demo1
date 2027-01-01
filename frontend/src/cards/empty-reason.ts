import type { EmptyReason } from '@/lib/api'

export const NOT_ENOUGH_DATA = 'Not enough data in this Window.'

const MESSAGES = {
  no_shared_days: 'The selected Indices share no dates.',
  too_few_days: NOT_ENOUGH_DATA,
}

/** What a chart says instead of drawing; undefined when there is no reason, or while loading. */
export function emptyMessageFor(reason: EmptyReason | undefined) {
  return reason ? MESSAGES[reason] : undefined
}

/**
 * Why a chart of Levels is empty, from all the selection's Shared Days and those in its Window.
 * Undefined while loading.
 */
export function levelsEmptyMessage(sharedDays: string[] | undefined, windowDays: string[] | undefined) {
  if (!sharedDays || !windowDays) return undefined
  if (sharedDays.length === 0) return emptyMessageFor('no_shared_days')
  return emptyMessageFor(windowDays.length < 2 ? 'too_few_days' : null)
}
