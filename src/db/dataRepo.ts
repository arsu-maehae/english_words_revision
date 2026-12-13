/** Actions on everything the user has stored. */
import { RESET_SCOPES } from '../lib/sync/scopes.ts'
import {
  cardStamp,
  deckStamp,
  ignoredStamp,
  logStamp,
  nextStamp,
  settingsStamp,
  syncIdOf,
} from '../lib/sync/stamp.ts'
import { SETTINGS_KEY } from '../types/settings.ts'
import type { ResetScope, SyncKind } from '../types/sync.ts'
import { db } from './db.ts'
import { ensure as ensureSettings } from './settingsRepo.ts'
import {
  bury,
  enqueue,
  getSyncState,
  SYNC_STATE_KEY,
  watermarkFor,
  type Replaced,
} from './syncMeta.ts'

export interface DataCounts {
  cards: number
  reviewLogs: number
  customDecks: number
  wordEdits: number
  ignoredWords: number
}

export async function countData(): Promise<DataCounts> {
  const [cards, reviewLogs, customDecks, wordEdits, ignoredWords] = await Promise.all([
    db.cards.count(),
    db.reviewLogs.count(),
    db.customDecks.count(),
    db.wordEdits.count(),
    db.ignoredWords.count(),
  ])
  return { cards, reviewLogs, customDecks, wordEdits, ignoredWords }
}

/** Whether this device holds anything of the user's own that signing in would take along. */
export async function hasOwnData(): Promise<boolean> {
  const counts = await countData()
  if (Object.values(counts).some((count) => count > 0)) return true
  const settings = await db.settings.get(SETTINGS_KEY)
  return settings !== undefined && settingsStamp(settings) !== undefined
}

/**
 * Take this device's study data away, whatever account it belongs to, without
 * deleting anything from any account. Theme and language belong to the device
 * and stay.
 */
export function clearDevice(): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    const before = await db.settings.get(SETTINGS_KEY)
    for (const table of db.tables) await table.clear()
    await ensureSettings()
    if (before !== undefined) {
      await db.settings.update(SETTINGS_KEY, {
        theme: before.theme,
        uiLanguage: before.uiLanguage,
      })
    }
  })
}

/** Every row of one erasable kind, as its key and time. */
async function rowsOf(kind: SyncKind): Promise<Replaced[]> {
  switch (kind) {
    case 'card':
      return (await db.cards.toArray()).map((c) => ({ key: c.id, previous: cardStamp(c) }))
    case 'reviewLog':
      return (await db.reviewLogs.toArray()).map((log) => ({
        key: log.syncId ?? syncIdOf(log),
        previous: logStamp(log),
      }))
    case 'customDeck':
      return (await db.customDecks.toArray()).map((d) => ({ key: d.id, previous: deckStamp(d) }))
    case 'wordEdit':
      return (await db.wordEdits.toArray()).map((e) => ({ key: e.wordId, previous: e.updatedAt }))
    case 'ignoredWord':
      return (await db.ignoredWords.toArray()).map((w) => ({
        key: w.wordId,
        previous: ignoredStamp(w),
      }))
    default:
      return []
  }
}

async function clearKind(kind: SyncKind): Promise<void> {
  if (kind === 'card') await db.cards.clear()
  else if (kind === 'reviewLog') await db.reviewLogs.clear()
  else if (kind === 'customDeck') await db.customDecks.clear()
  else if (kind === 'wordEdit') await db.wordEdits.clear()
  else if (kind === 'ignoredWord') await db.ignoredWords.clear()
}

/**
 * Erase here and, at the next sync, in the account: a tombstone for every record,
 * and a reset marker for the records only other devices know about.
 */
async function eraseEverywhere(scope: ResetScope, now: number): Promise<void> {
  const found: [SyncKind, Replaced[]][] = []
  for (const kind of RESET_SCOPES[scope]) found.push([kind, await rowsOf(kind)])

  let at = nextStamp(now, await watermarkFor('card'))
  for (const [, rows] of found) {
    for (const row of rows) at = nextStamp(at, row.previous)
  }
  for (const [kind, rows] of found) {
    await clearKind(kind)
    await bury(kind, rows, at)
  }
  await db.tombstones.put({ kind: 'reset', key: scope, deletedAt: at })
  await enqueue('reset', [scope])
}

/**
 * Forget what has been studied. Decks, edits, ignored words and settings stay.
 * While signed in this reaches the account; otherwise only this device.
 */
export function resetProgress(): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    const state = await getSyncState()
    if (state.signedIn) {
      await eraseEverywhere('progress', Date.now())
      return
    }
    for (const kind of RESET_SCOPES.progress) {
      await clearKind(kind)
      for (const table of [db.outbox, db.tombstones]) {
        await table.where('[kind+key]').between([kind, ''], [kind, '￿']).delete()
      }
    }
    // Linked but signed out: fetch everything again at the next sign-in.
    if (state.userId !== undefined) {
      const { cursor: _, ...rest } = state
      await db.syncState.put({ ...rest, key: SYNC_STATE_KEY })
    }
  })
}

/**
 * Empty every table and start the settings again, as on a first launch. While
 * signed in this reaches the account; otherwise it also unlinks the device.
 */
export function deleteAllData(): Promise<void> {
  return db.transaction('rw', db.tables, async () => {
    const state = await getSyncState()
    if (!state.signedIn) {
      for (const table of db.tables) await table.clear()
      await ensureSettings()
      return
    }
    const now = Date.now()
    await eraseEverywhere('everything', now)
    const before = await db.settings.get(SETTINGS_KEY)
    await db.settings.clear()
    await ensureSettings()
    // The defaults are now the user's choice, so they go to the other devices.
    await db.settings.update(SETTINGS_KEY, { updatedAt: nextStamp(now, before?.updatedAt) })
    await enqueue('settings', [SETTINGS_KEY])
  })
}
