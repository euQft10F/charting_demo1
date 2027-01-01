import { QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryClient, indicesQuery, levelsQuery, listUploaded, unlistDeleted } from '@/lib/queries'

/** A backend holding these Indices, which answers as the real one does. A and B are built in. */
let stored: string[]
/** The one Level that every Index has. */
let level: number

const entry = (name: string) => ({ name, start: '2024-01-01', end: '2024-01-02', uploaded: !['A', 'B'].includes(name) })

function respond(path: string) {
  const url = new URL(path, 'http://test')
  if (url.pathname === '/api/indices') return Response.json({ indices: stored.map(entry) })
  const names = url.searchParams.getAll('names')
  if (names.some((n) => !stored.includes(n))) return Response.json({ detail: 'Unknown Index' }, { status: 404 })
  return Response.json({ dates: ['2024-01-01'], series: names.map((name) => ({ name, values: [level] })) })
}

describe('when Indices are uploaded or lost', () => {
  beforeEach(() => {
    stored = ['A', 'B', 'Fund']
    level = 1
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

  /** Loads the Levels of two selections: one with the upload, one of built-in Indices only. */
  async function loadLevels(client: ReturnType<typeof createQueryClient>) {
    const withFund = levelsQuery(['A', 'Fund'])
    const builtIn = levelsQuery(['A', 'B'])
    await client.fetchQuery(withFund)
    await client.fetchQuery(builtIn)
    return { withFund, builtIn }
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
    const { withFund, builtIn } = await loadLevels(client)
    stored = ['A', 'B']

    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })

    expect(client.getQueryData(withFund.queryKey)).toBeUndefined()
    expect(client.getQueryData(builtIn.queryKey)).toBeDefined()
    close()
  })

  // Another tab, or a restart, can replace an upload without this page seeing its name go.
  it('asks for an upload’s chart data afresh once the list is reloaded, and keeps that of built-in Indices', async () => {
    const { client, close } = await openPage()
    const { withFund, builtIn } = await loadLevels(client)
    level = 2

    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })

    expect((await client.fetchQuery(withFund)).series[1].values).toEqual([2])
    expect((await client.fetchQuery(builtIn)).series[1].values).toEqual([1])
    close()
  })

  it('lists a stored upload even when reloading the list fails', async () => {
    const { client, listed, close } = await openPage()
    vi.stubGlobal('fetch', async () => Response.error())

    await listUploaded(client, [entry('New')])

    expect(listed()).toEqual(['A', 'B', 'Fund', 'New'])
    close()
  })

  it('takes a deleted upload off the list, with its chart data, even when reloading the list fails', async () => {
    const { client, listed, close } = await openPage()
    const { withFund, builtIn } = await loadLevels(client)
    vi.stubGlobal('fetch', async () => Response.error())

    await unlistDeleted(client, 'Fund')

    expect(listed()).toEqual(['A', 'B'])
    expect(client.getQueryData(withFund.queryKey)).toBeUndefined()
    expect(client.getQueryData(builtIn.queryKey)).toBeDefined()
    close()
  })
})
