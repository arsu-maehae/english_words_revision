/**
 * The `updatedAt` of a record: what last-writer-wins compares. Pure.
 *
 * The fallbacks are for rows written before schema version 4, and for rows in
 * an old backup. They come from the data itself, never from the clock, so two
 * devices holding the same old row give it the same time. The v4 upgrade uses
 * them too: changing one changes what that upgrade does.
 */
import type { StoredCard } from '../../types/card.ts'
import type { CustomDeck } from '../../types/deck.ts'
import type { IgnoredWord } from '../../types/ignored.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import { defaultSettings, SYNCED_SETTINGS, type StoredSettings } from '../../types/settings.ts'

/** The same review has the same key on every device. */
export function syncIdOf(log: Pick<ReviewLogEntry, 'cardId' | 'reviewedAt'>): string {
  return `${log.cardId}@${String(log.reviewedAt)}`
}

export const cardStamp = (card: Pick<StoredCard, 'updatedAt' | 'last_review' | 'due'>) =>
  card.updatedAt ?? card.last_review ?? card.due

export const logStamp = (log: Pick<ReviewLogEntry, 'updatedAt' | 'reviewedAt'>) =>
  log.updatedAt ?? log.reviewedAt

export const deckStamp = (deck: Pick<CustomDeck, 'updatedAt' | 'createdAt'>) =>
  deck.updatedAt ?? deck.createdAt

export const ignoredStamp = (row: Pick<IgnoredWord, 'updatedAt' | 'ignoredAt'>) =>
  row.updatedAt ?? row.ignoredAt

/**
 * Settings from before version 4 carry no time. Ones the user had changed get
 * the smallest possible, so they beat another device's untouched defaults and
 * lose to any change made since. Untouched ones stay without: never uploaded.
 */
export function settingsStamp(row: Partial<StoredSettings>): number | undefined {
  if (row.updatedAt !== undefined) return row.updatedAt
  const defaults = defaultSettings()
  const changed = SYNCED_SETTINGS.some(
    (field) =>
      row[field] !== undefined && JSON.stringify(row[field]) !== JSON.stringify(defaults[field]),
  )
  return changed ? 1 : undefined
}

/**
 * The time to give a write: `now`, but always later than everything it
 * replaces. So a change made after seeing another device's version wins over it
 * even when this device's clock is behind.
 */
export function nextStamp(now: number, ...replaced: readonly (number | undefined)[]): number {
  let stamp = now
  for (const earlier of replaced) {
    if (earlier !== undefined && earlier >= stamp) stamp = earlier + 1
  }
  return stamp
}
