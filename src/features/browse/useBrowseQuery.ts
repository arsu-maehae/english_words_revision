import { useCallback, useMemo } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { OPENED_PANEL, openedPanel } from '../../lib/browse/panelState.ts'
import { parseBrowseQuery, toSearchParams, type BrowseQuery } from '../../lib/browse/query.ts'

/**
 * The Browse query as held in the URL, and the ways of changing it. `lists` are
 * the ids of the word lists the vocabulary has; a link to another is ignored.
 */
export function useBrowseQuery(lists: readonly string[]) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const query = useMemo(() => parseBrowseQuery(params, lists), [params, lists])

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

  /** Another word in the open panel: the same history entry, so Back still closes it. */
  const showWord = useCallback(
    (wordId: string, page: number) => {
      setParams(toSearchParams({ ...query, page, word: wordId }), {
        replace: true,
        state: location.state as unknown,
      })
    },
    [location.state, query, setParams],
  )

  /** Close the panel: go back if opening it added a history entry, else (a shared link) drop it. */
  const closeWord = useCallback(() => {
    if (openedPanel(location.state)) {
      void navigate(-1)
      return
    }
    const { word: _closed, ...rest } = query
    update(rest, { replace: true })
  }, [location.state, navigate, query, update])

  return { query, update, openWord, showWord, closeWord }
}
