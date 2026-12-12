import type { RouterProviderProps } from 'react-router-dom'
import { OPENED_PANEL, openedPanel } from './panelState.ts'

type DataRouter = RouterProviderProps['router']

/**
 * When the app is opened directly on a word (a shared or bookmarked link),
 * put a plain Browse entry underneath it, so that Back closes the panel
 * instead of leaving Browse. Call before the first render.
 */
export async function putBrowseUnderPanel(router: DataRouter): Promise<void> {
  const { pathname, search } = router.state.location
  const state = router.state.location.state as unknown
  const params = new URLSearchParams(search)
  if (!pathname.endsWith('/browse') || !params.has('word') || openedPanel(state)) return

  params.delete('word')
  const rest = params.toString()
  await router.navigate(rest === '' ? pathname : `${pathname}?${rest}`, { replace: true })
  await router.navigate(`${pathname}${search}`, { state: OPENED_PANEL })
}
