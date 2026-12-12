import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { parseBrowseQuery, toSearchParams, type BrowseQuery } from '../../lib/browse/query.ts'

/** History state of an entry pushed by opening the detail panel. */
const OPENED_PANEL = { openedPanel: true }

/** The Browse query as held in the URL, and the ways of changing it. */
export function useBrowseQuery() {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const query = useMemo(() => parseBrowseQuery(params), [params])

  const update = useCallback(
    (next: BrowseQuery, options: { replace?: boolean } = {}) => {
      setParams(toSearchParams(next), options)
    },
    [setParams],
  )

  const openWord = useCallback(
    (wordId: string) => {
      setParams(toSearchParams({ ...query, word: wordId }), { state: OPENED_PANEL })
    },
    [query, setParams],
  )

  /** Close the panel: go back if opening it added a history entry, else (a shared link) drop it. */
  const closeWord = useCallback(() => {
    if ((location.state as Partial<typeof OPENED_PANEL> | null)?.openedPanel === true) {
      void navigate(-1)
      return
    }
    const { word: _closed, ...rest } = query
    update(rest, { replace: true })
  }, [location.state, navigate, query, update])

  return { query, update, openWord, closeWord }
}
