import { describe, expect, it } from 'vitest'

import {
  addSource,
  canSetRole,
  createDraft,
  MAX_SOURCE_BYTES,
  removeSource,
  renameColumn,
  setDateOrder,
  setRole,
  toUploadedIndices,
  withExisting,
  type UploadDraft,
  type UploadRole,
} from '@/lib/upload-draft'

const lines = (...rows: string[]) => rows.join('\n')

function added(result: ReturnType<typeof addSource>): UploadDraft {
  if (!result.ok) throw new Error(result.error)
  return result.draft
}

const addFile = (draft: UploadDraft, name: string, text: string) =>
  added(addSource(draft, { kind: 'file', name, text }))

/** The Indices there already are: built-in ones, then `uploads` of the Owner's. */
const existing = (uploads = 0, builtIn = ['Alpha', 'Beta']) => [
  ...builtIn.map((name) => ({ name, uploaded: false })),
  ...Array.from({ length: uploads }, (_, i) => ({ name: `Mine ${i + 1}`, uploaded: true })),
]

const empty = createDraft(existing())

/** A draft holding one file. */
const read = (text: string, name = 'fund.csv') => addFile(empty, name, text)

describe('reading a source', () => {
  it('reads a file with one value column into an Index to submit', () => {
    const draft = read(lines('Date,Fund', '2024-01-02,100', '2024-01-03,101.5'))
    expect(draft.canSubmit).toBe(true)
    expect(toUploadedIndices(draft)).toEqual([
      {
        name: 'Fund',
        role: 'strategy',
        levels: [
          { date: '2024-01-02', value: 100 },
          { date: '2024-01-03', value: 101.5 },
        ],
      },
    ])
  })
})

/** The first column's Levels as [date, value] pairs. */
const levels = (draft: UploadDraft, index = 0) =>
  draft.sources[0].columns[index].levels.map(({ date, value }) => [date, value])

describe('separators', () => {
  it('tells semicolons from decimal commas', () => {
    const draft = read(lines('Datum;A;B', '02.01.2024;100,5;20', '03.01.2024;101,25;21'))
    expect(levels(draft)).toEqual([['2024-01-02', 100.5], ['2024-01-03', 101.25]])
    expect(levels(draft, 1)).toEqual([['2024-01-02', 20], ['2024-01-03', 21]])
  })

  it('is not misled by a semicolon in a name', () => {
    const draft = read(lines('Date,Fund; net', '2024-01-02,100'))
    expect(draft.sources[0].columns[0].name).toBe('Fund; net')
  })

  it('reads quoted cells, Windows line ends, a byte order mark and blank lines', () => {
    const draft = read('\uFEFFDate,"Fund, net"\r\n\r\n2024-01-02,"1,234.5"\r\n\r\n')
    expect(draft.sources[0].header).toEqual(['Date', 'Fund, net'])
    expect(levels(draft)).toEqual([['2024-01-02', 1234.5]])
  })

  it('leaves out the empty columns that trailing separators make', () => {
    const draft = read(lines('Date,Fund,,', '2024-01-02,100,,'))
    expect(draft.sources[0].columns.map((c) => c.name)).toEqual(['Fund'])
  })
})

describe('dates', () => {
  it.each([
    ['2024/1/31'],
    ['2024.01.31'],
    ['31-01-2024'],
    ['2024-01-31T23:30:00.000Z'],
    ['2024-01-31 23:30:00-05:00'],
    ['1/31/2024 4:00 PM'],
    ['31.01.24'],
    ['1/31/24 16:00'],
    ['31-JAN-24'],
    ['31 January 2024'],
    ['"Jan 31, 2024"'],
  ])('reads %s, keeping the date as written', (date) => {
    const draft = read(lines('Date,Fund', `${date},100`))
    expect(levels(draft)).toEqual([['2024-01-31', 100]])
    expect(draft.sources[0].isDateOrderAmbiguous).toBe(false)
    expect(draft.canSubmit).toBe(true)
  })

  it.each([
    ['02-Jan-29', '2029-01-02'],
    ['02-Jan-30', '1930-01-02'],
    ['29-Feb-00', '2000-02-29'],
    ['5-Sept-2024', '2024-09-05'],
  ])('reads %s as %s', (date, iso) => {
    const draft = read(lines('Date,Fund', `${date},100`))
    expect(levels(draft)).toEqual([[iso, 100]])
    expect(draft.sources[0].isDateOrderAmbiguous).toBe(false)
  })

  it('takes a first row that starts with a month name as data', () => {
    expect(read(lines('02-Jan-24,1', '03-Jan-24,2')).sources[0]).toMatchObject({ header: null, rowCount: 2 })
  })

  it('works out the order from the whole column', () => {
    const draft = read(lines('Date,Fund', '03/04/2024,1', '03/14/2024,2'))
    expect(draft.sources[0]).toMatchObject({ dateOrder: 'month-first', isDateOrderAmbiguous: false })
    expect(levels(draft)).toEqual([['2024-03-04', 1], ['2024-03-14', 2]])
  })

  it('assumes day-first when ambiguous, and can be flipped, keeping names and roles', () => {
    const draft = read(lines('Date,Fund', '03/04/2024,1', '04/04/2024,2'))
    const [source] = draft.sources
    expect(source).toMatchObject({ dateOrder: 'day-first', isDateOrderAmbiguous: true })
    expect(levels(draft)).toEqual([['2024-04-03', 1], ['2024-04-04', 2]])

    const edited = setRole(renameColumn(draft, source.columns[0].id, 'Mine'), source.columns[0].id, 'benchmark')
    const flipped = setDateOrder(edited, source.id, 'month-first')
    expect(flipped.sources[0]).toMatchObject({ dateOrder: 'month-first', isDateOrderAmbiguous: true })
    expect(flipped.sources[0].columns[0]).toMatchObject({ id: source.columns[0].id, name: 'Mine', role: 'benchmark' })
    expect(levels(flipped)).toEqual([['2024-03-04', 1], ['2024-04-04', 2]])
    expect(flipped.overlap).toEqual({ start: '2024-03-04', end: '2024-04-04' })
  })
})

const values = (...cells: string[]) =>
  levels(read(['Date\tFund', ...cells.map((c, i) => `2024-01-0${i + 1}\t${c}`)].join('\n'))).map(([, v]) => v)

describe('numbers', () => {
  it('reads thousands separators', () => {
    expect(values('1,234.50', '1,234,567.8', '999')).toEqual([1234.5, 1234567.8, 999])
    expect(values('1.234,50', '1.234.567,8', '1.234')).toEqual([1234.5, 1234567.8, 1234])
    expect(values('1 234,5', '1\u00A0235,5')).toEqual([1234.5, 1235.5])
  })

  it('takes a lone comma before three digits as thousands, unless other cells show it is the decimal mark', () => {
    expect(values('1,234', '1,235')).toEqual([1234, 1235])
    expect(values('1,234', '1,2')).toEqual([1.234, 1.2])
    expect(values('0,123')).toEqual([0.123])
  })

  it('reads signs and exponents', () => {
    expect(values('+1.5', '-2', '1e3', '.5')).toEqual([1.5, -2, 1000, 0.5])
  })

  it.each([
    ['a semicolon file', ';', ['999', '1.001'], [999, 1.001], /unclear.*“1\.001” was read as 1\.001, not 1001/u, 3],
    ['a paste', '\t', ['99,123', '100,456'], [99123, 100456], /unclear.*“99,123” was read as 99123, not 99\.123/u, 2],
    ['decimal commas', ';', ['100,125'], [100.125], /unclear.*“100,125” was read as 100\.125, not 100125/u, 2],
  ])('warns when the decimal mark is a guess: %s', (_, sep, cells, expected, text, row) => {
    const draft = read(lines(`Date${sep}Fund`, ...cells.map((c, i) => `2024-01-0${i + 1}${sep}${c}`)))
    expect(levels(draft).map(([, v]) => v)).toEqual(expected)
    expect(draft.sources[0].warnings).toEqual([{ text: expect.stringMatching(text), row }])
    expect(draft.canSubmit).toBe(true)
  })

  it.each([
    ['another cell settles it', ';', ['1.001', '1.5']],
    ['commas separate the cells', ',', ['1.001']],
    ['both readings give the same numbers', ';', ['999', '1 000']],
  ])('does not warn about the decimal mark when %s', (_, sep, cells) => {
    const draft = read(lines(`Date${sep}Fund`, ...cells.map((c, i) => `2024-01-0${i + 1}${sep}${c}`)))
    expect(draft.sources[0].warnings).toEqual([])
  })
})

const addPaste = (draft: UploadDraft, text: string) =>
  added(addSource(draft, { kind: 'paste', text }))

const columns = (draft: UploadDraft) => draft.sources.flatMap((source) => source.columns)
const names = (draft: UploadDraft) => columns(draft).map((c) => c.name)

/** The column of this name, which must exist. */
function column(draft: UploadDraft, name: string) {
  const found = columns(draft).find((c) => c.name === name)
  if (!found) throw new Error(`No column ${name}`)
  return found
}

describe('names', () => {
  it.each(['', '0', 'Unnamed: 1', '0.0'])('gives a column headed "%s" the file’s name', (header) => {
    const draft = read(lines(`Date,${header}`, '2024-01-02,100'), 'S&P 500.csv')
    expect(columns(draft)[0]).toMatchObject({ name: 'S&P 500', isNameDefaulted: true })
    expect(draft.canSubmit).toBe(true)
  })

  it('numbers several unnamed columns, leaving named ones alone', () => {
    const draft = read(lines(',0,Gold,1', '2024-01-02,100,200,300'), 'funds.csv')
    expect(columns(draft).map((c) => [c.name, c.isNameDefaulted])).toEqual([
      ['funds 1', true],
      ['Gold', false],
      ['funds 2', true],
    ])
  })

  it('takes a first row that starts with a date as data', () => {
    const draft = read(lines('2024-01-02,100', '2024-01-03,101'), 'fund.csv')
    expect(draft.sources[0]).toMatchObject({ header: null, rowCount: 2 })
    expect(names(draft)).toEqual(['fund'])
    expect(levels(draft)).toEqual([['2024-01-02', 100], ['2024-01-03', 101]])
  })

  it('calls unnamed pasted columns "Pasted series", numbered apart', () => {
    const one = addPaste(empty, '2024-01-02\t100')
    const two = addPaste(one, '2024-01-02\t100')
    const four = addPaste(two, '2024-01-02\t100\t200')
    expect(four.sources.map((s) => s.name)).toEqual(['Pasted series', 'Pasted series 2', 'Pasted series 3'])
    expect(names(four)).toEqual(['Pasted series', 'Pasted series 2', 'Pasted series 1', 'Pasted series 3'])
    expect(four.canSubmit).toBe(true)
  })

  it('stops treating a name as made up once it is changed', () => {
    const draft = read(lines('Date,0', '2024-01-02,100'), 'fund.csv')
    const same = renameColumn(draft, columns(draft)[0].id, 'fund')
    expect(columns(same)[0].isNameDefaulted).toBe(true)
    const renamed = renameColumn(draft, columns(draft)[0].id, ' My fund ')
    expect(columns(renamed)[0].isNameDefaulted).toBe(false)
    expect(toUploadedIndices(renamed)[0].name).toBe('My fund')
  })
})

/** A file with one row and these value columns. */
const withColumns = (...headers: string[]) =>
  lines(['Date', ...headers].join(','), ['2024-01-02', ...headers.map((_, i) => 100 + i)].join(','))

const roles = (draft: UploadDraft) => Object.fromEntries(columns(draft).map((c) => [c.name, c.role]))

describe('default roles', () => {
  it('makes a column named as the Benchmark the Benchmark, and the others Strategies', () => {
    expect(roles(read(withColumns('A', 'My Benchmark', 'BMK 2')))).toEqual({
      A: 'strategy',
      'My Benchmark': 'benchmark',
      'BMK 2': 'strategy',
    })
  })

  it('excludes columns beyond five Strategies, across sources, with a note', () => {
    const first = addFile(empty, 'one.csv', withColumns('A', 'B', 'C', 'Benchmark'))
    const both = addFile(first, 'two.csv', withColumns('D', 'E', 'F', 'bmk'))
    expect(roles(both)).toEqual({
      A: 'strategy',
      B: 'strategy',
      C: 'strategy',
      Benchmark: 'benchmark',
      D: 'strategy',
      E: 'strategy',
      F: 'excluded',
      bmk: 'excluded',
    })
    expect(both.sources[0].notes).toEqual([])
    expect(both.sources[1].notes).toHaveLength(1)
    expect(both.sources[1].notes[0].text).toMatch(/F.*bmk.*5 Strategies/u)
  })

  it('excludes a column with text, warning where the text is', () => {
    const draft = read(lines('Date,A,Remark', '2024-01-02,100,ok'))
    expect(roles(draft)).toEqual({ A: 'strategy', Remark: 'excluded' })
    expect(draft.sources[0].warnings).toEqual([
      { text: expect.stringMatching(/excluded.*ok/iu), row: 2, column: 'Remark' },
    ])
    expect(draft.sources[0].notes).toEqual([])
    expect(draft.canSubmit).toBe(true)
    const included = setRole(draft, column(draft, 'Remark').id, 'strategy')
    expect(included.sources[0].warnings).toEqual([])
  })
})

describe('setRole', () => {
  it('excludes the old Benchmark when there are already five Strategies', () => {
    const draft = read(withColumns('Benchmark', 'A', 'B', 'C', 'D', 'E', 'F'))
    const changed = roles(setRole(draft, column(draft, 'F').id, 'benchmark'))
    expect(changed).toMatchObject({ F: 'benchmark', Benchmark: 'excluded', E: 'strategy' })
  })

  it('swaps the Benchmark with one of five Strategies', () => {
    const draft = read(withColumns('Benchmark', 'A', 'B', 'C', 'D', 'E'))
    const changed = roles(setRole(draft, column(draft, 'E').id, 'benchmark'))
    expect(changed).toMatchObject({ E: 'benchmark', Benchmark: 'strategy' })
  })

  it('refuses a sixth Strategy', () => {
    const draft = read(withColumns('A', 'B', 'C', 'D', 'E', 'F'))
    const { id } = column(draft, 'F')
    expect(canSetRole(draft, id, 'strategy')).toBe(false)
    expect(canSetRole(draft, id, 'benchmark')).toBe(true)
    expect(canSetRole(draft, column(draft, 'A').id, 'strategy')).toBe(true)
    expect(roles(setRole(draft, id, 'strategy')).F).toBe('excluded')
  })
})

describe('sources', () => {
  it('describes each source as it was written', () => {
    const rows = Array.from({ length: 7 }, (_, i) => `0${i + 1}/01/2024, ${i}`)
    const draft = read(lines('Date,Fund', ...rows), 'fund.csv')
    expect(draft.sources[0]).toMatchObject({ kind: 'file', name: 'fund.csv', rowCount: 7, header: ['Date', 'Fund'] })
    expect(draft.sources[0].previewRows).toHaveLength(5)
    expect(draft.sources[0].previewRows[1]).toEqual(['02/01/2024', ' 1'])
  })

  it('mixes files and pastes, and removes a source with its columns', () => {
    const file = addFile(empty, 'a.csv', withColumns('A'))
    const both = addPaste(file, withColumns('Benchmark'))
    expect(toUploadedIndices(both).map(({ name, role }) => [name, role])).toEqual([
      ['Benchmark', 'benchmark'],
      ['A', 'strategy'],
    ])
    expect(names(removeSource(both, both.sources[0].id))).toEqual(['Benchmark'])
    expect(removeSource(file, file.sources[0].id)).toEqual(empty)
  })

  it.each([
    ['nothing', ' \n'],
    ['a single column', '2024-01-02\n2024-01-03'],
    ['only a header', 'Date,Fund'],
  ])('refuses %s', (_, text) => {
    expect(addSource(empty, { kind: 'paste', text })).toEqual({
      ok: false,
      error: expect.stringMatching(/no table/iu),
    })
  })

  it('refuses a seventh source', () => {
    let draft = empty
    for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) draft = addFile(draft, `${name}.csv`, withColumns(name))
    expect(addSource(draft, { kind: 'file', name: 'G.csv', text: withColumns('G') })).toEqual({
      ok: false,
      error: expect.stringMatching(/6 sources/u),
    })
  })

  it('refuses more than 5 MB, also when pasted', () => {
    const text = lines('Date,Fund', '2024-01-02,100') + ' '.repeat(MAX_SOURCE_BYTES)
    const result = addSource(empty, { kind: 'paste', text })
    expect(result).toEqual({ ok: false, error: expect.stringMatching(/5 MB/u) })
  })
})

const setRoleOf = (draft: UploadDraft, name: string, role: UploadRole) =>
  setRole(draft, column(draft, name).id, role)

const rename = (draft: UploadDraft, from: string, to: string) => renameColumn(draft, column(draft, from).id, to)

const message = (text: RegExp, place: { row?: number; column?: string } = {}) => ({
  text: expect.stringMatching(text),
  ...place,
})

describe('what blocks submission', () => {
  it('dates that can’t be read, until the source is removed', () => {
    const good = addFile(empty, 'good.csv', withColumns('A'))
    const bad = addFile(good, 'bad.csv', lines('Name,B', '2024-01-02,1', 'London,2', 'Paris,3'))
    expect(bad.sources[1].errors).toEqual([message(/London.*not a date/u, { row: 3 })])
    expect(column(bad, 'B').role).toBe('excluded')
    expect(bad.canSubmit).toBe(false)
    expect(removeSource(bad, bad.sources[1].id).canSubmit).toBe(true)
  })

  it('dates that are not on the calendar, even in the first row', () => {
    const draft = read(lines('2024-02-30,1', '2024-03-01,2'))
    expect(draft.sources[0].errors).toEqual([message(/2024-02-30/u, { row: 1 })])
  })

  it.each([['02-Foo-2024'], ['Jan-24']])('%s, which is not a full date', (date) => {
    const draft = read(lines('Date,A', `${date},1`))
    expect(draft.sources[0].errors).toEqual([message(/not a date/u, { row: 2 })])
  })

  it('a two-digit year that could come first or last', () => {
    const draft = read(lines('Date,A', '24-01-02,1'))
    expect(draft.sources[0].errors).toEqual([message(/24-01-02.*four digits/u, { row: 2 })])
  })

  it('a missing date', () => {
    expect(read(lines('Date,A', '2024-01-02,1', ',2')).sources[0].errors).toEqual([message(/no date/iu, { row: 3 })])
  })

  it('text in an included column, but not in an excluded one', () => {
    const draft = read(lines('Date,A,B', '2024-01-02,1,1', '', '2024-01-03,2,oops', '2024-01-04,3,two'))
    expect(column(draft, 'B').errors).toEqual([])
    const included = setRoleOf(draft, 'B', 'strategy')
    expect(column(included, 'B').errors).toEqual([message(/oops.*1 more/u, { row: 4, column: 'B' })])
    expect(included.canSubmit).toBe(false)
  })

  it('a column without any values', () => {
    const draft = setRoleOf(read(lines('Date,A,B', '2024-01-02,1,NaN')), 'B', 'strategy')
    expect(column(draft, 'B').errors).toEqual([message(/no values/iu, { column: 'B' })])
    expect(draft.canSubmit).toBe(false)
  })

  it('an empty name', () => {
    const draft = rename(read(withColumns('A', 'B')), 'A', '  ')
    expect(columns(draft)[0].errors).toEqual([message(/name/iu)])
    expect(draft.canSubmit).toBe(false)
    expect(setRole(draft, columns(draft)[0].id, 'excluded').canSubmit).toBe(true)
  })

  it('a name used twice, in either case, on both columns', () => {
    const draft = rename(addFile(read(withColumns('A')), 'b.csv', withColumns('B')), 'B', ' a ')
    expect(columns(draft).map((c) => c.errors.length)).toEqual([1, 1])
    expect(columns(draft)[0].errors[0].text).toMatch(/twice|another/iu)
    expect(draft.canSubmit).toBe(false)
    expect(setRole(draft, columns(draft)[1].id, 'excluded').canSubmit).toBe(true)
  })

  it('the name of an Index there already is, whatever its case and surrounding spaces', () => {
    const draft = rename(read(withColumns('A')), 'A', ' alpha ')
    expect(columns(draft)[0].errors).toEqual([message(/already/u, { column: 'alpha' })])
    expect(draft.canSubmit).toBe(false)
  })

  it('a name that an Index has taken since the column was named, until it is free again', () => {
    const draft = read(withColumns('Fund'))
    const taken = withExisting(draft, existing(0, ['Alpha', 'Beta', 'FUND']))
    expect(columns(taken)[0].errors).toEqual([message(/already/u, { column: 'Fund' })])
    expect(taken.canSubmit).toBe(false)
    expect(withExisting(taken, existing()).canSubmit).toBe(true)
  })

  it.each([
    ['a zero', ['100', '0'], /“0”/u],
    ['negative values', ['100', '-1', '-2'], /“-1”.*1 more/u],
  ])('%s, at its place in the data', (_, cells, text) => {
    const draft = read(lines('Date,A', ...cells.map((c, i) => `2024-01-0${i + 1},${c}`)))
    const [first] = columns(draft)
    // The column stays included: it is the upload that is blocked.
    expect(first.role).toBe('strategy')
    expect(first.errors).toEqual([message(text, { row: 3, column: 'A' })])
    expect(first.errors[0].text).toMatch(/above 0/u)
    expect(draft.canSubmit).toBe(false)
    expect(columns(setRoleOf(draft, 'A', 'excluded'))[0].errors).toEqual([])
  })

  it('duplicate dates, while a column of the source is included', () => {
    const draft = read(lines('Date,A', '2024-01-02,1', '2024-01-03,2', '2024-01-02,3'))
    expect(draft.sources[0].errors).toEqual([message(/2024-01-02/u, { row: 4 })])
    expect(draft.sources[0].errors[0].text).not.toMatch(/intraday/u)
    expect(draft.canSubmit).toBe(false)
    expect(setRoleOf(draft, 'A', 'excluded').sources[0].errors).toEqual([])
  })

  it('several times on one date, as likely intraday data', () => {
    const draft = read(lines('Date,A', '2024-01-02 09:00,1', '2024-01-02 10:00,2'))
    expect(draft.sources[0].errors).toEqual([message(/intraday/u, { row: 3 })])
  })

  it('no dates shared by all included columns', () => {
    const draft = addFile(read(withColumns('A')), 'b.csv', lines('Date,B', '2025-01-02,1'))
    expect(draft).toMatchObject({ overlap: null, canSubmit: false, errors: [message(/share no dates/u)] })
    expect(setRoleOf(draft, 'B', 'excluded')).toMatchObject({ canSubmit: true, errors: [] })
  })

  it('no column included', () => {
    const draft = setRoleOf(read(withColumns('A')), 'A', 'excluded')
    expect(draft).toMatchObject({ overlap: null, canSubmit: false, errors: [message(/at least one column/u)] })
  })
})

const day = (i: number) => new Date(Date.UTC(1900, 0, 1 + i)).toISOString().slice(0, 10)

/** A file with one column of `n` Levels, one a day. */
function daily(n: number) {
  return lines('Date,A', ...Array.from({ length: n }, (_, i) => `${day(i)},100`))
}

/** A file of three columns, added when the Owner already has `uploads` Indices. */
const addThree = (uploads: number) => addFile(createDraft(existing(uploads)), 'fund.csv', withColumns('A', 'B', 'C'))

describe('the limits', () => {
  it('lets a series have 20,000 Levels', () => {
    expect(read(daily(20_000)).canSubmit).toBe(true)
  })

  it('blocks a longer series, while it is included', () => {
    const draft = read(daily(20_001))
    expect(columns(draft)[0].errors).toEqual([message(/20,001 Levels.*at most 20,000.*shorten.*exclude/iu, { column: 'A' })])
    expect(draft.canSubmit).toBe(false)
    expect(columns(setRoleOf(draft, 'A', 'excluded'))[0].errors).toEqual([])
  })

  it('lets an upload take the Owner up to 10 Indices', () => {
    expect(addThree(7)).toMatchObject({ canSubmit: true, errors: [] })
  })

  it('blocks an upload that would take the Owner past 10, until enough columns are excluded', () => {
    const draft = addThree(8)
    expect(draft.errors).toEqual([message(/at most 10 uploaded Indices.*have 8.*exclude 1 of the 3/iu)])
    expect(draft.canSubmit).toBe(false)
    // Renaming leaves the count alone, and says it once.
    expect(rename(draft, 'A', 'Z').errors).toEqual(draft.errors)
    expect(setRoleOf(draft, 'C', 'excluded')).toMatchObject({ canSubmit: true, errors: [] })
  })

  it('says when there is no room for any upload', () => {
    expect(addThree(10).errors).toEqual([message(/already have 10 uploaded Indices.*delete one/iu)])
  })

  it('counts the uploads there are now, not those there were when the file was added', () => {
    const fuller = withExisting(addThree(7), existing(8))
    expect(fuller).toMatchObject({ canSubmit: false, errors: [message(/exclude 1/iu)] })
    expect(withExisting(fuller, existing(7))).toMatchObject({ canSubmit: true, errors: [] })
  })

  it('lists the limit beside a problem with the dates', () => {
    const draft = addFile(addThree(8), 'late.csv', lines('Date,D', '2025-01-02,1'))
    expect(draft.errors).toEqual([message(/share no dates/u), message(/exclude 2 of the 4/iu)])
    expect(rename(draft, 'D', 'Z').errors).toEqual(draft.errors)
  })
})

describe('what only warns', () => {
  it('missing values, which are counted and left out of the Levels', () => {
    const cells = ['', 'NaN', 'NA', 'n/a', 'null', 'None', '-', '#N/A', '5']
    const draft = read(lines('Date,A', ...cells.map((c, i) => `2024-01-0${i + 1},${c}`), '2024-01-10'))
    expect(columns(draft)[0].warnings).toEqual([message(/9 missing/u, { column: 'A' })])
    expect(toUploadedIndices(draft)[0].levels).toEqual([{ date: '2024-01-09', value: 5 }])
    expect(draft.canSubmit).toBe(true)
  })

  it('unsorted dates, which are sorted', () => {
    const draft = read(lines('Date,A', '2024-01-03,2', '2024-01-02,1'))
    expect(draft.sources[0].warnings).toEqual([message(/order/u)])
    expect(levels(draft)).toEqual([['2024-01-02', 1], ['2024-01-03', 2]])
    expect(draft.canSubmit).toBe(true)
  })

  it('a column of positive values around 0, which looks like returns', () => {
    const cells = ['0.01', '0.002', '0.005']
    const draft = read(lines('Date,A', ...cells.map((c, i) => `2024-01-0${i + 1},${c}`)))
    expect(columns(draft)[0].warnings).toEqual([message(/returns/u, { column: 'A' })])
    expect(draft.canSubmit).toBe(true)
    expect(columns(setRoleOf(draft, 'A', 'excluded'))[0].warnings).toEqual([])
  })

  it('takes Levels starting at 1 as Levels', () => {
    const draft = read(lines('Date,A', '2024-01-02,1', '2024-01-03,0.98'))
    expect(columns(draft)[0].warnings).toEqual([])
  })

  it('a partial overlap, giving the dates shared', () => {
    const a = read(lines('Date,A', '2024-01-01,1', '2024-01-02,1', '2024-01-03,1'))
    const both = addFile(a, 'b.csv', lines('Date,B', '2024-01-02,1', '2024-01-03,1', '2024-01-04,1'))
    expect(both).toMatchObject({
      overlap: { start: '2024-01-02', end: '2024-01-03' },
      warnings: [message(/partly/u)],
      canSubmit: true,
    })
    expect(toUploadedIndices(both).map((index) => index.levels.length)).toEqual([3, 3])
    expect(setRoleOf(both, 'B', 'excluded')).toMatchObject({
      overlap: { start: '2024-01-01', end: '2024-01-03' },
      warnings: [],
    })
  })

  it('rows with more cells than the header', () => {
    const draft = read(lines('Date,A', '2024-01-02,100', '2024-01-03,100,5'))
    expect(draft.sources[0].warnings).toEqual([message(/more cells than the header has/u, { row: 3 })])
  })
})
