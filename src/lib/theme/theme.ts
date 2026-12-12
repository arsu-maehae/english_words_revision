/**
 * The light / dark theme. Tailwind's `dark:` styles follow the "dark" class on
 * <html> (see index.css). The inline script in index.html sets that class
 * before the first paint from the copy of the setting kept in localStorage;
 * keep the two in step.
 */
import type { Theme } from '../../types/settings.ts'

export const THEME_STORAGE_KEY = 'vocab-srs:theme'
export const DARK_QUERY = '(prefers-color-scheme: dark)'

/** Whether the page should be dark. "system" follows the operating system. */
export function isDark(theme: Theme, systemDark: boolean): boolean {
  return theme === 'dark' || (theme === 'system' && systemDark)
}

/** The header's colour, for the title bar around the page. */
const TITLE_BAR = { light: '#ffffff', dark: '#0f172b' }

export function applyTheme(theme: Theme, systemDark: boolean): void {
  const dark = isDark(theme, systemDark)
  document.documentElement.classList.toggle('dark', dark)
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', TITLE_BAR[dark ? 'dark' : 'light'])
}

/** Keep a copy of the setting where the page can read it before the database opens. */
export function rememberTheme(theme: Theme): void {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme)
  } catch {
    // Storage is unavailable: the theme is still applied, just not before first paint.
  }
}
