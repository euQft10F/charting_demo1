import { QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createQueryClient, indicesQuery, levelsQuery, listUploaded, unlistDeleted } from '@/lib/queries'

/** A backend holding these Indices, which answers as the real one does. A and B are built in. */
let stored: string[]
/** The one Level that every Index has. */
let level: number
/** The revision every upload has: a new one stands for other data under the same names. */
let revision: string
/** The paths asked for. */
let asked: string[]

function entry(name: string) {
  const uploaded = !['A', 'B'].includes(name)
  return { name, start: '2024-01-01', end: '2024-01-02', uploaded, revision: uploaded ? revision : null }
}

function respond(path: string) {
  asked.push(path)
  const url = new URL(path, 'http://test')
  if (url.pathname === '/api/indices') return Response.json({ indices: stored.map(entry) })
  const names = url.searchParams.getAll('names')
  if (names.some((n) => !stored.includes(n))) return Response.json({ detail: 'Unknown Index' }, { status: 404 })
  return Response.json({ dates: ['2024-01-01'], series: names.map((name) => ({ name, values: [level] })) })
}

/** A page that has loaded the list of Indices, and watches it as the app does. */
async function openPage() {
  const client = createQueryClient()
  const list = new QueryObserver(client, indicesQuery)
  const close = list.subscribe(() => {})
  await client.query(indicesQuery)
  const listed = () => list.getCurrentResult().data?.indices.map((i) => i.name)
  return { client, listed, close }
}

/** The Levels query for the names, made as a chart makes it, from the list the page has. */
function chartLevels(client: ReturnType<typeof createQueryClient>, names: string[]) {
  return levelsQuery(names, client.getQueryData(indicesQuery.queryKey)!.indices)
}

/** A backend from which no Levels asked for arrive. */
const withoutLevels = (path: string) =>
  path.startsWith('/api/levels') ? new Promise(() => {}) : Promise.resolve(respond(path))

describe('when Indices are uploaded or lost', () => {
  beforeEach(() => {
    stored = ['A', 'B', 'Fund']
    level = 1
    revision = 'first'
    asked = []
    vi.stubGlobal('fetch', (path: string) => Promise.resolve(respond(path)))
  })
  afterEach(() => vi.unstubAllGlobals())



  it('reloads the list of Indices when a chart asks for one that is unknown', async () => {
    const { client, listed, close } = await openPage()
    stored = ['A', 'B']

    await expect(client.query(chartLevels(client, ['A', 'Fund']))).rejects.toThrow('Unknown Index')

    await vi.waitFor(() => expect(listed()).toEqual(['A', 'B']))
    close()
  })

  it('keeps the chart data of Indices that have not changed when the list is reloaded', async () => {
    const { client, listed, close } = await openPage()
    const selections = [['A', 'Fund'], ['A', 'B']]
    // On show, as on a chart card.
    const unsubscribes = selections.map((names) => new QueryObserver(client, chartLevels(client, names)).subscribe(() => {}))
    await Promise.all(selections.map((names) => client.query(chartLevels(client, names))))
    stored = ['A', 'B', 'Fund', 'Other']

    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })
    await Promise.all(selections.map((names) => client.query(chartLevels(client, names))))

    expect(listed()).toContain('Other')
    expect(asked.filter((path) => path.startsWith('/api/levels'))).toHaveLength(2)
    unsubscribes.forEach((unsubscribe) => unsubscribe())
    close()
  })

  // Another tab, or a restart, can replace an upload without this page seeing its name go.
  it('asks for the chart data of a replaced upload once the list is reloaded', async () => {
    const { client, close } = await openPage()
    await client.query(chartLevels(client, ['A', 'Fund']))
    level = 2
    revision = 'second'

    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })

    expect((await client.query(chartLevels(client, ['A', 'Fund']))).series[1].values).toEqual([2])
    close()
  })

  it('keeps the previous chart while another selection loads, but never that of a replaced upload', async () => {
    const { client, close } = await openPage()
    const chart = new QueryObserver(client, chartLevels(client, ['A', 'Fund']))
    const unsubscribe = chart.subscribe(() => {})
    await client.query(chartLevels(client, ['A', 'Fund']))
    // Levels asked for from now on don't arrive.
    vi.stubGlobal('fetch', withoutLevels)

    chart.setOptions(chartLevels(client, ['A', 'B']))
    expect(chart.getCurrentResult().data?.series.map((s) => s.name)).toEqual(['A', 'Fund'])

    revision = 'second'
    await client.invalidateQueries({ queryKey: indicesQuery.queryKey })
    chart.setOptions(chartLevels(client, ['A', 'Fund']))

    expect(chart.getCurrentResult().data).toBeUndefined()
    unsubscribe()
    close()
  })

  it('lists a stored upload even when reloading the list fails', async () => {
    const { client, listed, close } = await openPage()
    vi.stubGlobal('fetch', () => Promise.resolve(Response.error()))

    await listUploaded(client, [entry('New')])

    expect(listed()).toEqual(['A', 'B', 'Fund', 'New'])
    close()
  })

  it('takes a deleted upload off the list even when reloading the list fails', async () => {
    const { client, listed, close } = await openPage()
    vi.stubGlobal('fetch', () => Promise.resolve(Response.error()))

    await unlistDeleted(client, 'Fund')

    expect(listed()).toEqual(['A', 'B'])
    close()
  })

  it('never gives a deleted upload’s data to a later upload of its name', async () => {
    const { client, close } = await openPage()
    await client.query(chartLevels(client, ['A', 'Fund']))
    vi.stubGlobal('fetch', () => Promise.resolve(Response.error()))

    await unlistDeleted(client, 'Fund')
    revision = 'second'
    await listUploaded(client, [entry('Fund')])

    expect(client.getQueryData(chartLevels(client, ['A', 'Fund']).queryKey)).toBeUndefined()
    close()
  })
})
