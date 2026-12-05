import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  fetchDrawdownPerformance,
  fetchDrawdownPeriods,
  fetchDrawdowns,
  fetchIndices,
  fetchLevels,
  fetchPerformanceBuckets,
} from '@/lib/api'

const range = { start: '2025-01-01', end: '2025-12-31' }

/** A `fetch` whose response never arrives, so only aborting its signal settles it. */
function pendingFetch(_path: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal
    if (!signal) return reject(new Error('fetch was given no signal'))
    signal.addEventListener('abort', () => reject(signal.reason))
  })
}

beforeEach(() => {
  vi.stubGlobal('fetch', pendingFetch)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('aborting the signal given to a fetcher aborts its request', () => {
  it.each<[string, (signal: AbortSignal) => Promise<unknown>]>([
    ['fetchIndices', (signal) => fetchIndices(signal)],
    ['fetchLevels', (signal) => fetchLevels(['A'], signal)],
    [
      'fetchPerformanceBuckets',
      (signal) => fetchPerformanceBuckets({ benchmark: 'A', strategies: ['B'], ...range, frequency: 'daily' }, signal),
    ],
    ['fetchDrawdowns', (signal) => fetchDrawdowns('A', ['B'], range, signal)],
    ['fetchDrawdownPeriods', (signal) => fetchDrawdownPeriods('A', range, 3, signal)],
    ['fetchDrawdownPerformance', (signal) => fetchDrawdownPerformance('A', ['B'], range, 3, signal)],
  ])('%s', async (_name, call) => {
    const controller = new AbortController()
    const request = call(controller.signal)
    controller.abort()
    await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  })
})
