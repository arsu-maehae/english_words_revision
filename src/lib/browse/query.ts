import { LEVELS, PARTS_OF_SPEECH } from '../../types/vocab.ts'
import { STATUSES, type BrowseFilters } from './filters.ts'

/** Everything the Browse URL holds, so that a view can be shared and gone back to. */
export interface BrowseQuery {
  /** Search text. */
  q: string
  filters: BrowseFilters
  /** 1-based. */
  page: number
  /** The word whose detail panel is open. */
  word?: string
}

const oneOf = <T extends string>(options: readonly T[], value: string | null): T | undefined =>
  options.find((option) => option === value)

/**
 * Read the query from URL parameters. Unknown or malformed values are ignored.
 * Word lists are open-ended (an optional data pack brings its own), so pass
 * the ids of the lists the vocabulary has to have an unknown one ignored too.
 */
export function parseBrowseQuery(params: URLSearchParams, lists?: readonly string[]): BrowseQuery {
  const requested = params.get('list') ?? ''
  const list = lists === undefined || lists.includes(requested) ? requested : ''
  const level = oneOf(LEVELS, params.get('level'))
  const pos = oneOf(PARTS_OF_SPEECH, params.get('pos'))
  const status = oneOf(STATUSES, params.get('status'))
  const deck = params.get('deck') ?? ''
  const word = params.get('word') ?? ''
  const page = Number(params.get('page') ?? '1')
  return {
    q: params.get('q') ?? '',
    filters: {
      ...(list === '' ? {} : { list }),
      ...(level === undefined ? {} : { level }),
      ...(pos === undefined ? {} : { pos }),
      ...(status === undefined ? {} : { status }),
      ...(deck === '' ? {} : { deck }),
    },
    page: Number.isInteger(page) && page > 0 ? page : 1,
    ...(word === '' ? {} : { word }),
  }
}

/** The URL parameters for a query. Defaults (empty, page 1) are left out. */
export function toSearchParams(query: BrowseQuery): URLSearchParams {
  const params = new URLSearchParams()
  if (query.q !== '') params.set('q', query.q)
  const { list, level, pos, status, deck } = query.filters
  for (const [key, value] of Object.entries({ list, level, pos, status, deck })) {
    if (value !== undefined) params.set(key, value)
  }
  if (query.page > 1) params.set('page', String(query.page))
  if (query.word !== undefined) params.set('word', query.word)
  return params
}
