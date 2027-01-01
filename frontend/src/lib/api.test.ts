import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchIndices, uploadIndices } from '@/lib/api'

/** A `fetch` whose response never arrives, so only aborting its signal settles it. */
function pendingFetch(_path: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal
    if (!signal) {
      reject(new Error('fetch was given no signal'))
      return
    }
    signal.addEventListener('abort', () => {
      reject(signal.reason as Error)
    })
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

it('says in words that a connection is lost while loading, too', async () => {
  vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')))
  await expect(fetchIndices(new AbortController().signal)).rejects.toThrow('Could not reach the backend.')
})

const respond = (status: number, body: string) => () => Promise.resolve(new Response(body, { status }))

describe('uploadIndices', () => {
  const fund = {
    name: 'Fund',
    role: 'strategy' as const,
    levels: [
      { date: '2024-01-02', value: 100 },
      { date: '2024-01-03', value: 101 },
    ],
  }

  it('sends each Index’s name, dates and values, without its role', async () => {
    const entry = { name: 'Fund', start: '2024-01-02', end: '2024-01-03', uploaded: true, revision: 'r1' }
    const fetch = vi.fn<ReturnType<typeof respond>>(respond(201, JSON.stringify({ indices: [entry] })))
    vi.stubGlobal('fetch', fetch)

    await expect(uploadIndices([fund])).resolves.toEqual({ indices: [entry] })
    const [path, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect([path, init.method]).toEqual(['/api/indices', 'POST'])
    expect(JSON.parse(init.body as string)).toEqual({
      indices: [{ name: 'Fund', dates: ['2024-01-02', '2024-01-03'], values: [100, 101] }],
    })
  })

  it.each([
    ['why the backend rejected the upload', respond(409, '{"detail":"Taken."}'), 'Taken.'],
    ['the status, when the backend gives no reason', respond(500, ''), 'Request failed (500)'],
    [
      'an unreachable backend, which the dev server’s proxy reports as a 502',
      respond(502, ''),
      'Could not reach the backend. Check your connection and try again.',
    ],
    [
      'a lost connection',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Could not reach the backend. Check your connection and try again.',
    ],
  ])('fails with %s', async (_, fetch, message) => {
    vi.stubGlobal('fetch', fetch)
    await expect(uploadIndices([fund])).rejects.toThrow(message)
  })
})
