/**
 * Everything the statistics page shows, from the stored rows. Pure: the page
 * loads the rows and draws the result.
 */
import type { StoredCard } from '../../types/card.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { Settings } from '../../types/settings.ts'
import type { Deck } from '../../types/deck.ts'
import { getDeckWordIds } from '../decks/deckWordIds.ts'
import { getDisplayEntry, type DisplaySources } from '../translations/displayEntry.ts'
import type { LoadedVocab } from '../vocab/validateVocab.ts'
import {
  activityCalendar,
  reviewsPerDay,
  streaks,
  tallyRetention,
  todayStats,
  type Tally,
} from './activity.ts'
import { cardStates, deckProgress, forecast, studiableWords, type StudyScope } from './current.ts'
import { studyDayBegins, studyDayNumber } from './days.ts'

export const RECENT_DAYS = 30

export interface ReviewHistory {
  /** Every log since the activity calendar begins. */
  recent: ReviewLogEntry[]
  /** The time of every review ever made. */
  times: number[]
  /** Retention counts of the answers older than `recent`. */
  older: Tally
}

export interface StatsInput {
  history: ReviewHistory
  cards: readonly StoredCard[]
  vocab: LoadedVocab
  sources: DisplaySources
  ignored: ReadonlySet<string>
  directions: Settings['directions']
  decks: readonly Deck[]
  now: number
}

export function buildStats({ history, cards, vocab, sources, ...input }: StatsInput) {
  const { ignored, directions, decks, now } = input
  const { recent } = history
  const translated = (wordId: string) => getDisplayEntry(wordId, sources) !== undefined
  const ids = vocab.entries.map((entry) => entry.id)
  const scope: StudyScope = {
    studiable: studiableWords(ids, translated, ignored),
    directions,
  }

  const monthStart = studyDayBegins(studyDayNumber(now) - RECENT_DAYS + 1)
  const recentTally = tallyRetention(recent)

  return {
    today: todayStats(recent, now),
    streaks: streaks(history.times, now),
    perDay: reviewsPerDay(recent, now, RECENT_DAYS),
    calendar: activityCalendar(recent, now),
    retention: {
      month: tallyRetention(recent.filter((log) => log.reviewedAt >= monthStart)),
      all: {
        passed: history.older.passed + recentTally.passed,
        total: history.older.total + recentTally.total,
      },
    },
    states: cardStates(cards, scope),
    forecast: forecast(cards, scope, now),
    decks: decks.map((deck) => ({
      deck,
      progress: deckProgress(getDeckWordIds(deck, vocab), cards, scope),
    })),
    awaiting: ids.filter((id) => !ignored.has(id) && !translated(id)).length,
  }
}

export type Stats = ReturnType<typeof buildStats>
