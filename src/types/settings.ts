import type { Direction } from './card.ts'

export type UiLanguage = 'en' | 'th'
export type Theme = 'system' | 'light' | 'dark'

export interface Settings {
  newCardsPerDay: number
  maxReviewsPerDay: number
  /** Target probability of recall for ts-fsrs. */
  desiredRetention: number
  /** Directions the user studies. A word has one card per enabled direction. */
  directions: Direction[]
  uiLanguage: UiLanguage
  theme: Theme
  /** When all data was last exported (epoch ms). Absent: never. */
  lastBackupAt?: number
  /** When Home's backup reminder was last dismissed (epoch ms). */
  backupReminderDismissedAt?: number
  /** When the first-run welcome on Home was dismissed (epoch ms). */
  welcomeDismissedAt?: number
}

/** Fresh copy of the default settings. The optional times start absent: never. */
export function defaultSettings(): Settings {
  return {
    newCardsPerDay: 20,
    maxReviewsPerDay: 200,
    desiredRetention: 0.9,
    directions: ['en-th'],
    uiLanguage: 'en',
    theme: 'system',
  }
}

/**
 * The settings that follow the user between devices. All the others (theme,
 * language, and when things were dismissed or backed up) belong to the device
 * and are NEVER synced.
 */
export const SYNCED_SETTINGS = [
  'newCardsPerDay',
  'maxReviewsPerDay',
  'desiredRetention',
  'directions',
] as const

/** Key of the single settings row. */
export const SETTINGS_KEY = 'app'

/** The settings row as stored. Missing fields fall back to the defaults. */
export type StoredSettings = Partial<Settings> & {
  key: typeof SETTINGS_KEY
  /** Epoch ms of the last change to a synced setting. Absent: never changed. */
  updatedAt?: number
}
