import type { UiLanguage } from '../types/settings.ts'
import { en, type Dictionary, type TranslationKey } from './en.ts'
import { th } from './th.ts'

export type { TranslationKey } from './en.ts'

export const DICTIONARIES: Record<UiLanguage, Dictionary> = { en, th }

export type Params = Record<string, string | number>

/**
 * Replace {placeholder}s with values from `params`. A placeholder with no
 * matching param is left as written, so a mistake is visible, not silent.
 */
export function interpolate(template: string, params?: Params): string {
  if (params === undefined) return template
  return template.replaceAll(/\{(\w+)\}/g, (whole, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : whole,
  )
}

/** The text for `key` in `language`, with placeholders filled in. */
export function translate(language: UiLanguage, key: TranslationKey, params?: Params): string {
  return interpolate(DICTIONARIES[language][key], params)
}

/** "th" if the browser language is Thai ("th", "th-TH"), otherwise "en". */
export function detectUiLanguage(browserLanguage: string | undefined): UiLanguage {
  return browserLanguage?.toLowerCase().startsWith('th') === true ? 'th' : 'en'
}

/** Format a number with the digit grouping of the UI language. */
export function formatNumber(value: number, language: UiLanguage): number | string {
  return value.toLocaleString(language === 'th' ? 'th-TH' : 'en-US')
}
