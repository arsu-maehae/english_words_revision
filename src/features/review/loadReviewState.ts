import { cardRepo, deckRepo, reviewLogRepo, settingsRepo, wordEditRepo } from '../../db/index.ts'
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
  customDecks: CustomDeck[]
  /** Review logs since the current study day began. */
  todayLogs: ReviewLogEntry[]
}

/** Read everything the review screen needs from IndexedDB, once. */
export async function loadReviewState(now: number): Promise<ReviewState> {
  const [settings, cards, edits, customDecks, todayLogs] = await Promise.all([
    settingsRepo.get(),
    cardRepo.getAllCards(),
    wordEditRepo.getAll(),
    deckRepo.getAllDecks(),
    reviewLogRepo.getByDateRange(getStudyDayStart(now), Number.MAX_SAFE_INTEGER),
  ])
  return { settings, cards, edits, customDecks, todayLogs }
}
