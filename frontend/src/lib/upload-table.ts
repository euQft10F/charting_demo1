import Papa from 'papaparse'

import { looksLikeDate } from '@/lib/upload-cells'

export interface ParsedRow {
  /** Counts from 1 in the original text, header included. */
  number: number
  cells: string[]
}

/** Raw text split into cells. The first column holds the dates. */
export interface ParsedTable {
  separator: string
  header: string[] | null
  /** The data rows, without blank ones. */
  rows: ParsedRow[]
  /** Positions of the columns that hold values. */
  valueColumns: number[]
}

/** In order of preference: a comma can also be a decimal mark. */
const SEPARATORS = ['\t', ';', ',']
const SAMPLE_ROWS = 20

const split = (text: string, separator: string, preview = 0) =>
  Papa.parse<string[]>(text, { delimiter: separator, newline: '\n', preview }).data

/** The separator that splits the most rows of a sample, above all into a date and something else. */
function findSeparator(text: string): string {
  const scores = SEPARATORS.map((separator) => {
    const rows = split(text, separator, SAMPLE_ROWS).filter((cells) => cells.length > 1)
    return rows.length + rows.filter(([first]) => looksLikeDate(first)).length * SAMPLE_ROWS
  })
  return SEPARATORS[scores.indexOf(Math.max(...scores))]
}

const isBlank = (cell: string | undefined) => (cell?.trim() ?? '') === ''

/** Splits text into a table, or gives null when it lacks a date column, a value column or a data row. */
export function readTable(rawText: string): ParsedTable | null {
  const text = rawText.replace(/^\uFEFF/u, '').replaceAll(/\r\n?/gu, '\n')
  const separator = findSeparator(text)
  const filled = split(text, separator)
    .map((cells, i) => ({ number: i + 1, cells }))
    .filter(({ cells }) => !cells.every(isBlank))
  if (filled.length === 0) return null

  const header = looksLikeDate(filled[0].cells[0]) ? null : filled[0].cells
  const rows = header ? filled.slice(1) : filled
  const width = filled.reduce((widest, { cells }) => Math.max(widest, cells.length), 0)
  const valueColumns = Array.from({ length: width }, (_, i) => i).filter(
    (i) => i > 0 && filled.some(({ cells }) => !isBlank(cells[i])),
  )
  return rows.length > 0 && valueColumns.length > 0 ? { separator, header, rows, valueColumns } : null
}
