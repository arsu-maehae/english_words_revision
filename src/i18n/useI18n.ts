import { createContext, useCallback, useContext, useEffect } from 'react'
import type { UiLanguage } from '../types/settings.ts'
import { detectUiLanguage, translate, type Params, type TranslationKey } from './translate.ts'

/** The UI language, provided by I18nProvider. */
export const I18nContext = createContext<UiLanguage | undefined>(undefined)

/** Keep <html lang> in step with the UI language (screen readers, fonts). `undefined` does nothing. */
export function useDocumentLanguage(language: UiLanguage | undefined): void {
  useEffect(() => {
    if (language !== undefined) document.documentElement.lang = language
  }, [language])
}

/**
 * The current UI language. Outside an I18nProvider (e.g. before the database
 * is open) it falls back to the browser's language.
 */
export function useUiLanguage(): UiLanguage {
  return useContext(I18nContext) ?? detectUiLanguage(navigator.language)
}

export type TFunction = (key: TranslationKey, params?: Params) => string

/** `t('home.studyDeck', { deck })` in the current UI language. */
export function useT(): TFunction {
  const language = useUiLanguage()
  return useCallback((key, params) => translate(language, key, params), [language])
}
