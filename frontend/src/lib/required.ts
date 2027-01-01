/** The value, which the caller knows is there; says so loudly if it is not. */
export function required<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new Error('A required value is missing')
  return value
}
