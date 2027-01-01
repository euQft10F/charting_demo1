export type DateOrder = 'day-first' | 'month-first'

const TIME = String.raw`(?:(?:T|\s+)(?<time>\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:\s?[AP]M)?)\s?(?:Z|UTC|[+-]\d{2}:?\d{2})?)?`
const datePattern = (date: string) => new RegExp(`^${date}${TIME}$`, 'iu')

const YEAR_FIRST = datePattern(String.raw`(?<year>\d{4})(?<sep>[-/.])(?<month>\d{1,2})\k<sep>(?<day>\d{1,2})`)
/** Named as if the month came first. */
const YEAR_LAST = datePattern(String.raw`(?<month>\d{1,2})(?<sep>[-/.])(?<day>\d{1,2})\k<sep>(?<year>\d{4})`)
const SHORT_YEAR_LAST = datePattern(String.raw`(?<month>\d{1,2})(?<sep>[/.])(?<day>\d{1,2})\k<sep>(?<year>\d{2})`)
/** Not read, as `24-01-02` is as likely a shortened ISO date as one that ends in its year. */
const UNCLEAR_YEAR = datePattern(String.raw`\d{1,2}-\d{1,2}-\d{1,2}`)
/** `02-Jan-2024`, `2 January 2024`, `02-Jan-24` */
const DAY_MONTH_NAME = datePattern(
  String.raw`(?<day>\d{1,2})(?<sep>[-/. ])(?<month>[a-z]+)\k<sep>(?<year>\d{4}|\d{2})`,
)
/** `Jan 2, 2024` */
const MONTH_NAME_DAY = datePattern(String.raw`(?<month>[a-z]+) (?<day>\d{1,2}),? (?<year>\d{4})`)

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
]

/** The month's number, from its English name or the first three letters of it. */
function readMonthName(name: string): string | null {
  const text = name.toLowerCase()
  const index = MONTHS.findIndex((month) => text === month || text === month.slice(0, 3))
  if (index >= 0) return String(index + 1)
  return text === 'sept' ? '9' : null
}

/** Two-digit years follow Excel: 00 to 29 are in the 2000s, 30 to 99 in the 1900s. */
const fullYear = (year: string) => (year.length === 4 ? year : `${Number(year) < 30 ? '20' : '19'}${year}`)

/** Twelve is only midnight with AM; `12:00` alone is noon. */
const MIDNIGHT = /^(0?0:00(:00(\.0+)?)?(\s?AM)?|12:00(:00(\.0+)?)?\s?AM)$/iu

/** A cell written like a date, which need not be on the calendar. */
interface DateParts {
  year: string
  month: string
  day: string
  /** The month and day could be the other way round, as in `03/04/2024`; here the month is taken to come first. */
  isOrderOpen: boolean
  time: string
}

function splitDate(cell: string): DateParts | null {
  const text = cell.trim()
  const open = YEAR_LAST.exec(text) ?? SHORT_YEAR_LAST.exec(text)
  const named = DAY_MONTH_NAME.exec(text) ?? MONTH_NAME_DAY.exec(text)
  const groups = (open ?? named ?? YEAR_FIRST.exec(text))?.groups
  if (!groups) return null
  const month = named ? readMonthName(groups.month) : groups.month
  if (month === null) return null
  return { year: fullYear(groups.year), month, day: groups.day, isOrderOpen: open !== null, time: groups.time ?? '' }
}

/** Whether a cell is written like a date, even one that isn't on the calendar. */
export const looksLikeDate = (cell: string) => splitDate(cell) !== null

/** The ISO date, or null when it isn't on the calendar. */
function toIso(parts: DateParts, order: DateOrder): string | null {
  const { year } = parts
  const isSwapped = parts.isOrderOpen && order === 'day-first'
  const [month, day] = isSwapped ? [parts.day, parts.month] : [parts.month, parts.day]
  const daysInMonth = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()
  if (Number(month) < 1 || Number(month) > 12 || Number(day) < 1 || Number(day) > daysInMonth) return null
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
}

export interface DateReading {
  order: DateOrder
  /** Some dates could be read either way round, and none settles which. */
  isAmbiguous: boolean
  /** One ISO date per cell, or null where there is none. */
  dates: (string | null)[]
  /** The first cell without a date, and why. */
  unreadable: { index: number; reason: 'missing' | 'unclear-year' | 'not-a-date' } | null
  /** The time beside each date, or '' for none and for midnight. */
  times: string[]
}

function findUnreadable(cells: string[], dates: (string | null)[]): DateReading['unreadable'] {
  const index = dates.indexOf(null)
  if (index < 0) return null
  const text = cells[index].trim()
  return { index, reason: text === '' ? 'missing' : UNCLEAR_YEAR.test(text) ? 'unclear-year' : 'not-a-date' }
}

/** Reads a column of dates, working out the day and month order from all of them unless it is given. */
export function readDates(cells: string[], order?: DateOrder): DateReading {
  const parts = cells.map((cell) => splitDate(cell))
  const open = parts.filter((p) => p?.isOrderOpen === true)
  const failures = (o: DateOrder) => open.filter((p) => p !== null && toIso(p, o) === null).length
  const [dayFirst, monthFirst] = [failures('day-first'), failures('month-first')]
  const used = order ?? (monthFirst < dayFirst ? 'month-first' : 'day-first')
  const dates = parts.map((p) => p && toIso(p, used))
  return {
    order: used,
    isAmbiguous: open.length > 0 && dayFirst === 0 && monthFirst === 0,
    dates,
    unreadable: findUnreadable(cells, dates),
    times: parts.map((p) => (p && !MIDNIGHT.test(p.time) ? p.time : '')),
  }
}

export type DecimalMark = '.' | ','

const SPACED = String.raw`\d{1,3}(?:[ \u00A0\u202F']\d{3})+`
/** A number, whose thousands may be separated. A leading 0 rules that out: `0,123` has a decimal comma. */
const numberPattern = (thousands: string, decimal: string) =>
  new RegExp(
    String.raw`^[+-]?(?=[${decimal}]?\d)(?:[1-9]\d{0,2}(?:[${thousands}]\d{3})+|${SPACED}|\d+)?(?:[${decimal}]\d*)?(?:e[+-]?\d+)?$`,
    'iu'
  )
const NUMBER = { '.': numberPattern(',', '.'), ',': numberPattern('.', ',') }

export interface DecimalMarkReading {
  mark: DecimalMark
  /** The first cell that would be another number with the other mark, when no cell settles which it is. */
  doubtfulCell: string | null
}

/** Works out the decimal mark from the cells that can only be read one way. */
export function findDecimalMark(cells: Iterable<string>, separator: string): DecimalMarkReading {
  if (separator === ',') return { mark: '.', doubtfulCell: null }
  const only = { '.': 0, ',': 0 }
  let doubtfulCell: string | null = null
  let hasComma = false
  for (const cell of cells) {
    const text = cell.trim()
    const [point, comma] = [NUMBER['.'].test(text), NUMBER[','].test(text)]
    if (point && !comma) only['.']++
    if (comma && !point) only[',']++
    if (point && comma && /[.,]/u.test(text)) {
      doubtfulCell ??= cell
      if (text.includes(',')) hasComma = true
    }
  }
  if (only['.'] !== only[',']) return { mark: only[','] > only['.'] ? ',' : '.', doubtfulCell: null }
  // A lone `1,234` could be either; semicolons are used where the comma is the decimal mark.
  return { mark: separator === ';' && hasComma ? ',' : '.', doubtfulCell }
}

const MISSING = new Set(['', 'nan', 'na', 'n/a', 'null', 'none', '-', '#n/a'])

/** A cell's number, null when it is missing, or undefined when it is text. */
export function readNumber(cell: string, mark: DecimalMark): number | null | undefined {
  const text = cell.trim()
  if (MISSING.has(text.toLowerCase())) return null
  if (!NUMBER[mark].test(text)) return undefined
  const plain = text.replace(mark === '.' ? /[, \u00A0\u202F']/gu : /[. \u00A0\u202F']/gu, '').replace(',', '.')
  const value = Number(plain)
  return Number.isFinite(value) ? value : undefined
}
