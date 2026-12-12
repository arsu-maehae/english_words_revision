import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { settingsRepo } from '../db/index.ts'
import { applyTheme, DARK_QUERY, rememberTheme } from '../lib/theme/theme.ts'

/** Applies the theme setting, and follows the system live while it is "system". */
export default function ThemeSync() {
  const theme = useLiveQuery(async () => (await settingsRepo.get()).theme, [])

  useEffect(() => {
    if (theme === undefined) return undefined
    rememberTheme(theme)
    const system = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null
    const apply = () => {
      applyTheme(theme, system?.matches === true)
    }
    apply()
    system?.addEventListener('change', apply)
    return () => {
      system?.removeEventListener('change', apply)
    }
  }, [theme])

  return null
}
