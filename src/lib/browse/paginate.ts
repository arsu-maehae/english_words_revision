export const PAGE_SIZE = 50

export interface Page<T> {
  items: readonly T[]
  /** The page shown: the requested one, clamped to what exists. */
  page: number
  /** At least 1, even with no items. */
  pageCount: number
}

/** One page of `items` (1-based). */
export function paginate<T>(items: readonly T[], page: number, size = PAGE_SIZE): Page<T> {
  const pageCount = Math.max(1, Math.ceil(items.length / size))
  const clamped = Math.min(Math.max(1, page), pageCount)
  return { items: items.slice((clamped - 1) * size, clamped * size), page: clamped, pageCount }
}
