import { detectUiLanguage } from '../i18n/translate.ts'
import {
  defaultSettings,
  SETTINGS_KEY,
  type Settings,
  type StoredSettings,
} from '../types/settings.ts'
import { db } from './db.ts'

/** Defaults, overridden by whatever fields the stored row has. */
function merge(row: StoredSettings | undefined): Settings {
  const defaults = defaultSettings()
  return {
    newCardsPerDay: row?.newCardsPerDay ?? defaults.newCardsPerDay,
    maxReviewsPerDay: row?.maxReviewsPerDay ?? defaults.maxReviewsPerDay,
    desiredRetention: row?.desiredRetention ?? defaults.desiredRetention,
    directions: row?.directions ?? defaults.directions,
    uiLanguage: row?.uiLanguage ?? defaults.uiLanguage,
    theme: row?.theme ?? defaults.theme,
    // Optional: kept absent, not undefined, until they happen.
    ...(row?.lastBackupAt === undefined ? {} : { lastBackupAt: row.lastBackupAt }),
    ...(row?.backupReminderDismissedAt === undefined
      ? {}
      : { backupReminderDismissedAt: row.backupReminderDismissedAt }),
    ...(row?.welcomeDismissedAt === undefined
      ? {}
      : { welcomeDismissedAt: row.welcomeDismissedAt }),
  }
}

/** Current settings, with defaults filled in for anything not stored. */
export async function get(): Promise<Settings> {
  return merge(await db.settings.get(SETTINGS_KEY))
}

/**
 * Create the settings row if it does not exist yet: the defaults, with the UI
 * language taken from the browser (Thai if it starts with "th"). This is the
 * only place the language is detected, so a saved choice is never overridden.
 */
export function ensure(): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    if ((await db.settings.get(SETTINGS_KEY)) === undefined) {
      await db.settings.put({
        key: SETTINGS_KEY,
        ...defaultSettings(),
        uiLanguage: detectUiLanguage(navigator.language),
      })
    }
  })
}

/** Change some settings. Returns the full settings after the change. */
export function update(patch: Partial<Settings>): Promise<Settings> {
  return db.transaction('rw', db.settings, async () => {
    const next: Settings = { ...merge(await db.settings.get(SETTINGS_KEY)), ...patch }
    await db.settings.put({ key: SETTINGS_KEY, ...next })
    return next
  })
}
