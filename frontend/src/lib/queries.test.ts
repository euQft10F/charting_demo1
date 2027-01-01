import { QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryClient, indicesQuery, levelsQuery } from '@/lib/queries'

/** A backend holding these Indices, which answers as the real one does. */
let stored: string[]

const entry = (name: string) => ({ name, start: '2024-01-01', end: '2024-01-02', uploaded: true })

function respond(path: string) {
  const url = new URL(path, 'http://test')
  if (url.pathname === '/api/indices') return Response.json({ indices: stored.map(entry) })
  const names = url.searchParams.getAll('names')
  if (names.some((n) => !stored.includes(n))) return Response.json({ detail: 'Unknown Index' }, { status: 404 })
  return Response.json({ dates: ['2024-01-01'], series: names.map((name) => ({ name, values: [1] })) })
}

describe('when Indices are lost', () => {
  beforeEach(() => {
    stored = ['A', 'B', 'Fund']
    vi.stubGlobal('fetch', async (path: string) => respond(path))
  })
  afterEach(() => vi.unstubAllGlobals())

  /** A page that has loaded the list of Indices, and watches it as the app does. */
  async function openPage() {
    const client = createQueryClient()
    const list = new QueryObserver(client, indicesQuery)
    const close = list.subscribe(() => {})
    await client.fetchQuery(indicesQuery)
    const listed = () => list.getCurrentResult().data?.indices.map((i) => i.name)
    return { client, listed, close }
  }

  it('reloads the list of Indices when a chart asks for one that is unknown', async () => {
    const { client, listed, close } = await openPage()
    stored = ['A', 'B']

    await expect(client.fetchQuery(levelsQuery(['A', 'Fund']))).rejects.toThrow('Unknown Index')

    await vi.waitFor(() => expect(listed()).toEqual(['A', 'B']))
    close()
  })

  it('drops the chart data of an Index that is gone from the list, as its name can be reused', async () => {
    const { client, close } = await openPage()
    const withFund = levelsQuery(['A', 'Fund'])
    const without = levelsQuery(['A', 'B'])
    await client.fetchQuery(withFund)
    await client.fetchQuery(without)
    stored = ['A', 'B']

    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })

    expect(client.getQueryData(withFund.queryKey)).toBeUndefined()
    expect(client.getQueryData(without.queryKey)).toBeDefined()
    close()
  })
})
