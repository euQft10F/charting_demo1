import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { fetchIndices } from '@/lib/api'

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

// Every fetcher goes through the same helper, and the types make each pass it a signal.
it('aborts its request when the signal given to a fetcher is aborted', async () => {
  const controller = new AbortController()
  const request = fetchIndices(controller.signal)
  controller.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
})
