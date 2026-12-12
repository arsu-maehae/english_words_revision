import {
  cardRepo,
  deckRepo,
  ignoredRepo,
  reviewLogRepo,
  settingsRepo,
  wordEditRepo,
} from '../../db/index.ts'
import { getStudyDayStart } from '../../lib/time/studyDay.ts'
import type { StoredCard } from '../../types/card.ts'
import type { CustomDeck } from '../../types/deck.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { Settings } from '../../types/settings.ts'
import type { WordEdit } from '../../types/translation.ts'

/** The user's data the review screen starts from. */
export interface ReviewState {
  settings: Settings
  cards: StoredCard[]
  edits: WordEdit[]
  /** Ids of the words the user ignores. */
  ignored: ReadonlySet<string>
  customDecks: CustomDeck[]
  /** Review logs since the current study day began. */
  todayLogs: ReviewLogEntry[]
}

/** Read everything the review screen needs from IndexedDB, once. */
export async function loadReviewState(now: number): Promise<ReviewState> {
  const [settings, cards, edits, ignoredRows, customDecks, todayLogs] = await Promise.all([
    settingsRepo.get(),
    cardRepo.getAllCards(),
    wordEditRepo.getAll(),
    ignoredRepo.getAll(),
    deckRepo.getAllDecks(),
    reviewLogRepo.getByDateRange(getStudyDayStart(now), Number.MAX_SAFE_INTEGER),
  ])
  const ignored = new Set(ignoredRows.map((row) => row.wordId))
  return { settings, cards, edits, ignored, customDecks, todayLogs }
}
