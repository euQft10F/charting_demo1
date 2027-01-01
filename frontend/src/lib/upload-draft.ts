import type { IndexInfo } from '@/lib/api'
import { MAX_STRATEGIES } from '@/lib/strategies'
import type { DateOrder } from '@/lib/upload-cells'
import { readSource, withDates, type ReadColumn, type ReadSource } from '@/lib/upload-source'
import type { DateRange } from '@/lib/window'

export type { DateOrder }

/** What an included column is for. A starting selection only: an uploaded column is an ordinary Index. */
export type IncludedRole = 'benchmark' | 'strategy'

export type UploadRole = IncludedRole | 'excluded'

/** A file or paste to read. A paste has no name of its own. */
export type SourceInput = { kind: 'file'; name: string; text: string } | { kind: 'paste'; text: string }

/** A problem or remark. `row` counts from 1 as in the original text, header included. */
export interface UploadMessage {
  text: string
  row?: number
  column?: string
}

export interface DatedLevel {
  /** ISO date. */
  date: string
  value: number
}

export interface UploadColumn {
  id: string
  name: string
  /** The name was made up, and has not been changed since: suggest renaming it. */
  isNameDefaulted: boolean
  role: UploadRole
  /** Readable Levels in date order, without missing values. */
  levels: DatedLevel[]
  /** Why this column blocks submission; always empty when it is excluded. */
  errors: UploadMessage[]
  /** Always empty when the column is excluded. */
  warnings: UploadMessage[]
}

export interface UploadSource {
  id: string
  kind: 'file' | 'paste'
  /** The file name, or "Pasted series" (numbered if needed). */
  name: string
  /** The text's size in UTF-8 bytes. */
  size: number
  /** Data rows, without any header. */
  rowCount: number
  /** The original header cells, or null when there is no header row. */
  header: string[] | null
  /** The first five data rows, as written. */
  previewRows: string[][]
  dateOrder: DateOrder
  /** The dates read either way round, so offer to flip `dateOrder`. */
  isDateOrderAmbiguous: boolean
  /** Problems with the dates. Dates that can't be read block until the source is removed. */
  errors: UploadMessage[]
  /** What to check, such as columns excluded because they contain text. */
  warnings: UploadMessage[]
  /** Columns excluded because the Strategies were full. */
  notes: UploadMessage[]
  columns: UploadColumn[]
}

/** What a draft needs to know of an Index there already is. */
export type ExistingIndex = Pick<IndexInfo, 'name' | 'uploaded'>

/** Everything the interface shows. Plain immutable data. */
export interface UploadDraft {
  /** Names an upload may not reuse: those of every Index there already is. */
  takenNames: string[]
  /** How many of those the Owner uploaded. */
  uploadedCount: number
  sources: UploadSource[]
  /** Problems across sources: no column included, no shared dates, too many uploads. */
  errors: UploadMessage[]
  /** Those of `errors` that the dates cause, kept to be reused while the dates stay as they are. */
  dateErrors: UploadMessage[]
  /** Warnings across sources: partial overlap. */
  warnings: UploadMessage[]
  /** The dates every included column shares; null when there are none. */
  overlap: DateRange | null
  /** Whether nothing blocks submission, in the draft, its sources or its columns. */
  canSubmit: boolean
}

export interface UploadedIndex {
  name: string
  role: IncludedRole
  levels: DatedLevel[]
}

export const MAX_SOURCES = 6
// Keep in step with MAX_LEVELS in backend/app/schemas.py.
export const MAX_LEVELS = 20_000
// Keep in step with MAX_UPLOADS_PER_OWNER in backend/app/uploads.py.
export const MAX_UPLOADS_PER_OWNER = 10
export const MAX_SOURCE_BYTES = 5 * 1024 * 1024
/** `MAX_SOURCE_BYTES` to show. */
export const SOURCE_SIZE_LIMIT = `${MAX_SOURCE_BYTES / 1024 / 1024} MB`
export const TOO_LARGE = `Larger than ${SOURCE_SIZE_LIMIT}.`
export const TOO_MANY_SOURCES = `There can be at most ${MAX_SOURCES} sources; remove one first.`

export type AddSourceResult = { ok: true; draft: UploadDraft } | { ok: false; error: string }

const NO_TABLE = 'No table found: it needs a column of dates, at least one column of values and a row of data.'

/** The draft's sources, which `readSource` made, with their hidden details. */
const sourcesOf = (draft: UploadDraft) => draft.sources as ReadSource[]

const columnsOf = (sources: ReadSource[]) => sources.flatMap((source) => source.columns)

/** The parts of a draft that come from the Indices there are. */
function fromExisting(existing: ExistingIndex[]): Pick<UploadDraft, 'takenNames' | 'uploadedCount'> {
  return { takenNames: existing.map((i) => i.name), uploadedCount: existing.filter((i) => i.uploaded).length }
}

export function createDraft(existing: ExistingIndex[]): UploadDraft {
  const unchecked = { errors: [], dateErrors: [], warnings: [], overlap: null, canSubmit: false }
  return { ...fromExisting(existing), sources: [], ...unchecked }
}

/** The dates that every column has, from Levels in date order. */
function sharedDates(columns: UploadColumn[]): string[] {
  const [first = [], ...rest] = columns.map((c) => c.levels)
  return rest.reduce(
    (shared, levels) => {
      let i = 0
      return shared.filter((date) => {
        while (i < levels.length && levels[i].date < date) i++
        return levels[i]?.date === date
      })
    },
    first.map((level) => level.date),
  )
}

const list = (names: string[]) =>
  names.length > 3 ? `${names.length} columns` : names.join(', ').replace(/, ([^,]*)$/, ' and $1')

/** Explains the columns that started excluded because the Strategies were full. */
function limitNotes(columns: ReadColumn[]): UploadMessage[] {
  const names = columns.filter((c) => c.exclusion === 'strategy-limit').map((c) => c.name)
  return names.length ? [{ text: `Excluded ${list(names)}: there can be at most ${MAX_STRATEGIES} Strategies.` }] : []
}

/** Warns of the columns that started excluded because their values can't be used. */
function unusableColumns(columns: ReadColumn[]): UploadMessage[] {
  return columns.flatMap(({ name, problem, exclusion }) =>
    problem && exclusion === 'problem' ? [{ ...problem, text: `Excluded: ${problem.text}`, column: name }] : [],
  )
}

const isIncluded = (column: UploadColumn) => column.role !== 'excluded'
const isStrategy = (column: UploadColumn) => column.role === 'strategy'
const isBenchmark = (column: UploadColumn) => column.role === 'benchmark'

/** Names that differ only in case or surrounding spaces count as the same (keep in step with backend/app/uploads.py). */
const nameKey = (name: string) => name.trim().toLowerCase()

/** The sources with their messages, given their names and roles. */
function checkSources(sources: ReadSource[], takenNames: string[]): ReadSource[] {
  const taken = new Set(takenNames.map(nameKey))
  const uses = new Map<string, number>()
  for (const column of columnsOf(sources).filter(isIncluded)) {
    const key = nameKey(column.name)
    uses.set(key, (uses.get(key) ?? 0) + 1)
  }
  const nameProblem = (name: string): string | null => {
    const key = nameKey(name)
    if (!key) return 'Enter a name.'
    if (taken.has(key)) return 'There is already an Index with this name: choose another.'
    return (uses.get(key) ?? 0) > 1 ? 'Another column has the same name.' : null
  }
  const lengthProblem = ({ levels }: ReadColumn): UploadMessage | null => {
    if (levels.length <= MAX_LEVELS) return null
    const [count, max] = [levels.length, MAX_LEVELS].map((n) => n.toLocaleString('en'))
    return { text: `${count} Levels, but an Index can have at most ${max}: shorten the series or exclude the column.` }
  }
  const checkColumn = (column: ReadColumn): ReadColumn => {
    if (!isIncluded(column)) return { ...column, errors: [], warnings: [] }
    const name = column.name.trim()
    const place = (message: UploadMessage) => (name ? { ...message, column: name } : message)
    const problem = nameProblem(name)
    const ofName = problem ? { text: problem } : null
    const errors = [ofName, column.problem, column.levelProblem, lengthProblem(column)].filter((m) => m !== null)
    return { ...column, errors: errors.map(place), warnings: column.remarks.map(place) }
  }
  return sources.map((source) => {
    const duplicateDate = source.columns.some(isIncluded) ? source.duplicateDate : null
    return {
      ...source,
      errors: [source.dateProblem, duplicateDate].filter((m) => m !== null),
      warnings: [...source.rowRemarks, ...source.dateRemarks, ...unusableColumns(source.columns)],
      notes: limitNotes(source.columns),
      columns: source.columns.map(checkColumn),
    }
  })
}

/** Checks the included columns against each other's dates. */
function compareDates(sources: ReadSource[]): Pick<UploadDraft, 'dateErrors' | 'warnings' | 'overlap'> {
  const included = columnsOf(sources).filter(isIncluded)
  if (!included.length) {
    const dateErrors = sources.length ? [{ text: 'Include at least one column.' }] : []
    return { dateErrors, warnings: [], overlap: null }
  }
  const dates = sharedDates(included)
  if (!dates.length) {
    // A column without Levels says so itself.
    const areAllFilled = included.every((c) => c.levels.length > 0)
    const dateErrors = areAllFilled ? [{ text: 'The included columns share no dates, so they can’t be compared.' }] : []
    return { dateErrors, warnings: [], overlap: null }
  }
  const overlap = { start: dates[0], end: dates[dates.length - 1] }
  const isPartial = included.some(({ levels }) => {
    return levels[0].date < overlap.start || levels[levels.length - 1].date > overlap.end
  })
  const warnings = isPartial ? [{ text: 'The included columns only partly overlap in time.' }] : []
  return { dateErrors: [], warnings, overlap }
}

/** Blocks an upload that would take the Owner over their limit, saying how many columns to leave out. */
function checkUploadLimit(sources: ReadSource[], uploadedCount: number): UploadMessage[] {
  const included = columnsOf(sources).filter(isIncluded).length
  const room = Math.max(MAX_UPLOADS_PER_OWNER - uploadedCount, 0)
  if (included <= room) return []
  const text = room
    ? `You can keep at most ${MAX_UPLOADS_PER_OWNER} uploaded Indices and already have ${uploadedCount}: exclude ${included - room} of the ${included} columns.`
    : `You already have ${uploadedCount} uploaded Indices, the most you can keep, so no more can be uploaded.`
  return [{ text }]
}

/** The draft with these sources, checked afresh. Renaming leaves the dates alone, so they needn't be compared again. */
function withSources(draft: UploadDraft, sources: ReadSource[], { datesChanged = true } = {}): UploadDraft {
  const checked = checkSources(sources, draft.takenNames)
  const { dateErrors, warnings, overlap } = datesChanged ? compareDates(checked) : draft
  const errors = [...dateErrors, ...checkUploadLimit(checked, draft.uploadedCount)]
  const columns = columnsOf(checked)
  const isBlocked = [{ errors }, ...checked, ...columns].some((part) => part.errors.length > 0)
  const canSubmit = columns.some(isIncluded) && !isBlocked
  return { ...draft, sources: checked, errors, dateErrors, warnings, overlap, canSubmit }
}

/** The draft checked against the Indices there are now; the draft itself when nothing it needs of them has changed. */
export function withExisting(draft: UploadDraft, existing: ExistingIndex[]): UploadDraft {
  const next = fromExisting(existing)
  const isSame =
    next.uploadedCount === draft.uploadedCount &&
    next.takenNames.length === draft.takenNames.length &&
    next.takenNames.every((name, i) => name === draft.takenNames[i])
  return isSame ? draft : withSources({ ...draft, ...next }, sourcesOf(draft), { datesChanged: false })
}

/** Gives new columns their starting roles, guessed from their names, leaving the earlier columns' roles in place. */
function assignRoles(columns: ReadColumn[], earlier: ReadColumn[]): ReadColumn[] {
  let hasBenchmark = earlier.some(isBenchmark)
  let strategies = earlier.filter(isStrategy).length
  return columns.map((column) => {
    const exclude = (exclusion: ReadColumn['exclusion']): ReadColumn => ({ ...column, role: 'excluded', exclusion })
    if (column.problem) return exclude('problem')
    if (!hasBenchmark && /benchmark|bmk/i.test(column.name)) {
      hasBenchmark = true
      return { ...column, role: 'benchmark' }
    }
    if (strategies >= MAX_STRATEGIES) return exclude('strategy-limit')
    strategies++
    return { ...column, role: 'strategy' }
  })
}

/** Reads a source. Refused when it holds no table (a date column, a value column and a data row) or there are too many sources. */
export function addSource(draft: UploadDraft, input: SourceInput): AddSourceResult {
  const size = new TextEncoder().encode(input.text).length
  if (draft.sources.length >= MAX_SOURCES) return { ok: false, error: TOO_MANY_SOURCES }
  if (size > MAX_SOURCE_BYTES) return { ok: false, error: TOO_LARGE }
  const earlier = sourcesOf(draft)
  const source = readSource(input, size, earlier)
  if (!source) return { ok: false, error: NO_TABLE }

  // Without dates no column can be used, so they all stay excluded.
  const added = source.dateProblem
    ? source
    : { ...source, columns: assignRoles(source.columns, columnsOf(earlier)) }
  return { ok: true, draft: withSources(draft, [...earlier, added]) }
}

/** Makes the Benchmark a Strategy, or excludes it if the Strategies are full. */
function withoutBenchmark(sources: ReadSource[]): ReadSource[] {
  const columns = columnsOf(sources)
  const old = columns.find(isBenchmark)
  const role = columns.filter(isStrategy).length < MAX_STRATEGIES ? 'strategy' : 'excluded'
  return old ? mapColumn(sources, old.id, (c) => ({ ...c, role })) : sources
}

/** Replaces one column. */
function mapColumn(sources: ReadSource[], columnId: string, change: (column: ReadColumn) => ReadColumn): ReadSource[] {
  return sources.map((source) =>
    source.columns.some((c) => c.id === columnId)
      ? { ...source, columns: source.columns.map((c) => (c.id === columnId ? change(c) : c)) }
      : source,
  )
}

export function removeSource(draft: UploadDraft, sourceId: string): UploadDraft {
  return withSources(
    draft,
    sourcesOf(draft).filter((s) => s.id !== sourceId),
  )
}

export function renameColumn(draft: UploadDraft, columnId: string, name: string): UploadDraft {
  return withSources(
    draft,
    mapColumn(sourcesOf(draft), columnId, (c) => (c.name === name ? c : { ...c, name, isNameDefaulted: false })),
    { datesChanged: false },
  )
}

/**
 * Gives a column a role. A new Benchmark makes the old one a Strategy, or excludes it if the
 * Strategies are full. Does nothing when `canSetRole` is false.
 */
export function setRole(draft: UploadDraft, columnId: string, role: UploadRole): UploadDraft {
  if (!canSetRole(draft, columnId, role)) return draft
  const place = (sources: ReadSource[], newRole: UploadRole) =>
    mapColumn(sources, columnId, (c) => ({ ...c, role: newRole, exclusion: null }))
  // Leaving its old role first frees a place that the old Benchmark can take.
  const vacated = place(sourcesOf(draft), 'excluded')
  return withSources(draft, place(role === 'benchmark' ? withoutBenchmark(vacated) : vacated, role))
}

/** Whether a column can take a role: false only for a Strategy when they are full. */
export function canSetRole(draft: UploadDraft, columnId: string, role: UploadRole): boolean {
  if (role !== 'strategy') return true
  return columnsOf(sourcesOf(draft)).filter((c) => isStrategy(c) && c.id !== columnId).length < MAX_STRATEGIES
}

/** Reads a source's dates the other way round, keeping its names and roles. */
export function setDateOrder(draft: UploadDraft, sourceId: string, order: DateOrder): UploadDraft {
  return withSources(
    draft,
    sourcesOf(draft).map((s) => (s.id === sourceId ? withDates(s, order) : s)),
  )
}

/** The included columns, Benchmark first; only meaningful when `canSubmit`. */
export function toUploadedIndices(draft: UploadDraft): UploadedIndex[] {
  const columns = columnsOf(sourcesOf(draft))
  return (['benchmark', 'strategy'] as const).flatMap((role) =>
    columns.filter((c) => c.role === role).map(({ name, levels }) => ({ name: name.trim(), role, levels })),
  )
}
