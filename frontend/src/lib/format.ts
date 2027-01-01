export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** A count with its noun, such as "1 row" or "1,234 rows". */
export const countOf = (count: number, singular: string, plural: string) =>
  `${count.toLocaleString('en')} ${count === 1 ? singular : plural}`
