import { countOf } from '@/lib/format'
import {
  findDecimalMark,
  readDates,
  readNumber,
  type DateOrder,
  type DateReading,
  type DecimalMark,
  type DecimalMarkReading,
} from '@/lib/upload-cells'
import type { DatedLevel, SourceInput, UploadColumn, UploadMessage, UploadSource } from '@/lib/upload-draft'
import { readTable, type ParsedTable } from '@/lib/upload-table'

/** A column with what was read from its cells, so that later actions needn't read them again. */
export interface ReadColumn extends UploadColumn {
  /** One per data row; null where missing or text. */
  values: (number | null)[]
  /** Why the values can't be used, whatever the column's role. */
  problem: UploadMessage | null
  /** Why the Levels block submission while the column is included, which it starts as. */
  levelProblem: UploadMessage | null
  /** What is odd about the values, whatever the column's role. */
  remarks: UploadMessage[]
  /** Why the column started excluded; null once its role has been chosen. */
  exclusion: 'problem' | 'strategy-limit' | null
}

/** A source with its dates as written. */
export interface ReadSource extends UploadSource {
  dateCells: string[]
  /** The place of each data row in the original text. */
  rowNumbers: number[]
  /** The first date that can't be read. */
  dateProblem: UploadMessage | null
  /** The first date that comes again. */
  duplicateDate: UploadMessage | null
  /** What is odd about the rows and numbers, whatever the date order. */
  rowRemarks: UploadMessage[]
  /** What is odd about the dates, read in this order. */
  dateRemarks: UploadMessage[]
  columns: ReadColumn[]
}

let lastId = 0
const newId = () => `upload-${++lastId}`

/** A column's dated Levels in date order; dates that can't be read are left out. */
function datedLevels({ dates }: DateReading, columns: (number | null)[][]): DatedLevel[][] {
  const rows = dates.flatMap((date, row) => (date === null ? [] : [{ date, row }]))
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  return columns.map((values) =>
    rows.flatMap(({ date, row }) => {
      const value = values[row]
      return value === null ? [] : [{ date, value }]
    }),
  )
}

const shorten = (cell: string) => (cell.length > 40 ? `${cell.slice(0, 40)}…` : cell)

function findDateProblem({ unreadable }: DateReading, { dateCells, rowNumbers }: ReadSource): UploadMessage | null {
  if (!unreadable) return null
  const { index, reason } = unreadable
  const cell = `“${shorten(dateCells[index].trim())}”`
  const text = {
    missing: 'There is no date. The first column must hold the dates.',
    'unclear-year': `${cell} has an unclear year. Write years with four digits.`,
    'not-a-date': `${cell} is not a date. The first column must hold the dates.`,
  }[reason]
  return { text, row: rowNumbers[index] }
}

function findDuplicateDate({ dates, times }: DateReading, { rowNumbers }: ReadSource): UploadMessage | null {
  const firstTimes = new Map<string, string>()
  let duplicate: number | null = null
  for (const [i, date] of dates.entries()) {
    if (date === null) continue
    const time = firstTimes.get(date)
    if (time === undefined) {
      firstTimes.set(date, times[i])
      continue
    }
    if (time !== times[i]) {
      const text = `${date} has several times. This looks like intraday data; only daily data is supported.`
      return { text, row: rowNumbers[i] }
    }
    duplicate ??= i
  }
  if (duplicate === null) return null
  return { text: `${dates[duplicate]} appears more than once.`, row: rowNumbers[duplicate] }
}

/** Whether the dates, leaving out unreadable ones, are in order. */
function isSorted({ dates }: DateReading): boolean {
  let last = ''
  return dates.every((date) => {
    if (date === null) return true
    const isInOrder = date >= last
    last = date
    return isInOrder
  })
}

/** Reads a source's dates, in the given order or the likeliest, and puts them on its Levels. */
export function withDates(source: ReadSource, order?: DateOrder): ReadSource {
  const reading = readDates(source.dateCells, order)
  const levels = datedLevels(
    reading,
    source.columns.map((c) => c.values),
  )
  return {
    ...source,
    dateOrder: reading.order,
    isDateOrderAmbiguous: reading.isAmbiguous,
    dateProblem: findDateProblem(reading, source),
    duplicateDate: findDuplicateDate(reading, source),
    dateRemarks: isSorted(reading) ? [] : [{ text: 'The dates were not in order, so they have been sorted.' }],
    columns: source.columns.map((column, i) => ({ ...column, levels: levels[i] })),
  }
}

/** The first of "name", "name 2", "name 3" and so on that isn't taken. */
function freeName(name: string, taken: string[], number = 1): string {
  const candidate = number === 1 ? name : `${name} ${number}`
  return taken.includes(candidate) ? freeName(name, taken, number + 1) : candidate
}

const PASTED = 'Pasted series'

const isNumber = (cell: string) => (['.', ','] as const).some((mark) => typeof readNumber(cell, mark) === 'number')

/** Whether a header cell is no name: blank, a bare number however written, or pandas' `Unnamed: N`. */
const isMissingName = (cell: string) => /^(Unnamed: \d+)?$/iu.test(cell) || isNumber(cell)

/** Names for the value columns. Those without one share `base`, numbered if there are several. */
function nameColumns(
  { header, valueColumns }: ParsedTable,
  base: string,
  taken: string[],
): Pick<UploadColumn, 'name' | 'isNameDefaulted'>[] {
  const names = valueColumns.map((index) => header?.[index]?.trim() ?? '')
  const isNumbered = names.filter(isMissingName).length > 1
  let number = 0
  return names.map((name) => {
    if (!isMissingName(name)) return { name, isNameDefaulted: false }
    if (!isNumbered) return { name: freeName(base, taken), isNameDefaulted: true }
    do number++
    while (taken.includes(`${base} ${number}`))
    return { name: `${base} ${number}`, isNameDefaulted: true }
  })
}

/** Reads a column's values and checks them. */
function readValues(
  { rows }: ParsedTable,
  index: number,
  mark: DecimalMark,
): Pick<ReadColumn, 'values' | 'problem' | 'levelProblem' | 'remarks'> {
  const texts: { cell: string; row: number }[] = []
  const values = rows.map(({ cells, number }) => {
    const cell = cells[index] ?? ''
    const value = readNumber(cell, mark)
    if (value !== undefined) return value
    texts.push({ cell: cell.trim(), row: number })
    return null
  })
  const present = values.filter((v) => v !== null)
  const missingCount = values.length - present.length - texts.length

  const remarks: UploadMessage[] = []
  if (missingCount) remarks.push({ text: `${countOf(missingCount, 'missing value', 'missing values')}.` })
  if (looksLikeReturns(present)) {
    remarks.push({ text: 'This looks like returns, not Levels. Returns are not converted.' })
  }
  const firstText = texts.at(0)
  let problem: UploadMessage | null = null
  if (firstText) {
    problem = describeText(firstText, texts.length)
  } else if (present.length === 0) {
    problem = { text: 'No values.' }
  }
  return { values, problem, levelProblem: findLevelProblem(rows, index, values), remarks }
}

/** Follows the first of `count` bad cells, which is the one quoted. */
const andMore = (count: number) => (count > 1 ? ` (and ${count - 1} more like it)` : '')

/** Blocks on the first Level that is zero or negative. */
function findLevelProblem(rows: ParsedTable['rows'], index: number, values: (number | null)[]): UploadMessage | null {
  const bad = values.flatMap((value, row) => (value !== null && value <= 0 ? [row] : []))
  if (bad.length === 0) return null
  const { cells, number } = rows[bad[0]]
  const cell = shorten(cells[index].trim())
  return { text: `Levels must be above 0, but “${cell}” is not${andMore(bad.length)}.`, row: number }
}

function describeText({ cell, row }: { cell: string; row: number }, count: number): UploadMessage {
  return { text: `“${shorten(cell)}” is not a number${andMore(count)}.`, row }
}

/** Levels are seldom as close to 0 as returns are. */
function looksLikeReturns(values: number[]): boolean {
  const total = values.reduce((sum, v) => sum + v, 0)
  return values.some((v) => v <= 0) || (values.length > 0 && total / values.length < 0.5)
}

/** Warns of the first row that is wider than the header, as its cells may be in the wrong columns. */
function findWideRow({ header, rows }: ParsedTable): UploadMessage[] {
  const row = header && rows.find(({ cells }) => cells.slice(header.length).some((cell) => cell.trim()))
  return row ? [{ text: 'There are more cells than the header has. Check that the columns are right.', row: row.number }] : []
}

/** Warns of a decimal mark that is only a guess: with the other, numbers would be 1000 times larger or smaller. */
function describeDecimalMark({ rows }: ParsedTable, { mark, doubtfulCell }: DecimalMarkReading): UploadMessage[] {
  if (doubtfulCell === null) return []
  const row = rows.find(({ cells }) => cells.slice(1).includes(doubtfulCell))?.number
  const other = mark === '.' ? ',' : '.'
  const [used, unused] = [readNumber(doubtfulCell, mark), readNumber(doubtfulCell, other)]
  return [{ text: `The decimal mark is unclear: “${doubtfulCell.trim()}” was read as ${used}, not ${unused}.`, row }]
}

/**
 * Reads a file or paste, or gives null when it holds no table. Its columns are named, clear of `earlier`
 * sources for a paste, but all excluded and without messages: roles and checks are up to the draft.
 */
export function readSource(input: SourceInput, size: number, earlier: UploadSource[]): ReadSource | null {
  const table = readTable(input.text)
  if (!table) return null
  const { header, rows, valueColumns, separator } = table
  const decimalMark = findDecimalMark(
    rows.flatMap(({ cells }) => cells.slice(1)),
    separator,
  )
  const isFile = input.kind === 'file'
  const names = isFile
    ? nameColumns(table, input.name.replace(/(.)\.[^.]+$/u, '$1'), [])
    : nameColumns(
        table,
        PASTED,
        earlier.flatMap((s) => s.columns.map((c) => c.name)),
      )
  const id = newId()
  // Builds each column once; nothing is copied over and over.
  // oxlint-disable-next-line oxc/no-map-spread
  const columns = valueColumns.map((index, i): ReadColumn => ({
    id: newId(),
    ...names[i],
    role: 'excluded',
    exclusion: null,
    ...readValues(table, index, decimalMark.mark),
    levels: [],
    errors: [],
    warnings: [],
  }))
  const source: ReadSource = {
    id,
    kind: input.kind,
    name: isFile
      ? input.name
      : freeName(
          PASTED,
          earlier.map((s) => s.name),
        ),
    size,
    rowCount: rows.length,
    header,
    previewRows: rows.slice(0, 5).map((row) => row.cells),
    dateOrder: 'day-first',
    isDateOrderAmbiguous: false,
    dateCells: rows.map(({ cells }) => cells[0]),
    rowNumbers: rows.map((row) => row.number),
    dateProblem: null,
    duplicateDate: null,
    rowRemarks: [...findWideRow(table), ...describeDecimalMark(table, decimalMark)],
    dateRemarks: [],
    errors: [],
    warnings: [],
    notes: [],
    columns,
  }
  return withDates(source)
}
