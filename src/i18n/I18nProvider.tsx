import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { settingsRepo } from '../db/index.ts'
import type { UiLanguage } from '../types/settings.ts'
import { detectUiLanguage } from './translate.ts'
import { I18nContext, useDocumentLanguage } from './useI18n.ts'

interface I18nProviderProps {
  children: ReactNode
  /** Used until the saved setting has loaded, so there is no flash of the wrong language. */
  initialLanguage?: UiLanguage
}

/**
 * Provides the UI language: `settings.uiLanguage`, kept live, so changing the
 * setting re-renders every translated string. Must be inside an open database.
 */
export function I18nProvider({ children, initialLanguage }: I18nProviderProps) {
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  const language = settings?.uiLanguage ?? initialLanguage ?? detectUiLanguage(navigator.language)
  useDocumentLanguage(language)
  return <I18nContext value={language}>{children}</I18nContext>
}
