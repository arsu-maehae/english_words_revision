/**
 * Statistics about how things stand now. Unlike the history ones, these leave
 * out ignored words, words with no translation, and directions that are
 * switched off: none of those are being studied.
 */
import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import { studyDayNumber } from './days.ts'

/** A review interval of this many days or more makes a card "mature". */
export const MATURE_DAYS = 21

export interface StudyScope {
  /** Words that can be studied: translated and not ignored. */
  studiable: ReadonlySet<string>
  /** The enabled directions. */
  directions: readonly Direction[]
}

export function studiableWords(
  wordIds: Iterable<string>,
  isTranslated: (wordId: string) => boolean,
  ignored: ReadonlySet<string>,
): Set<string> {
  const out = new Set<string>()
  for (const wordId of wordIds) {
    if (!ignored.has(wordId) && isTranslated(wordId)) out.add(wordId)
  }
  return out
}

/** Cards that have been answered at least once and are being studied. */
function startedCards(cards: readonly StoredCard[], { studiable, directions }: StudyScope) {
  return cards.filter(
    (card) =>
      card.state !== State.New && studiable.has(card.wordId) && directions.includes(card.direction),
  )
}

const isMature = (card: StoredCard) =>
  card.state === State.Review && card.scheduled_days >= MATURE_DAYS

export interface CardStates {
  /** Word + direction pairs never answered. */
  new: number
  /** Learning and relearning. */
  learning: number
  young: number
  mature: number
}

export function cardStates(cards: readonly StoredCard[], scope: StudyScope): CardStates {
  const started = startedCards(cards, scope)
  const counts = { new: 0, learning: 0, young: 0, mature: 0 }
  for (const card of started) {
    if (card.state !== State.Review) counts.learning += 1
    else if (isMature(card)) counts.mature += 1
    else counts.young += 1
  }
  counts.new = scope.studiable.size * scope.directions.length - started.length
  return counts
}

export const FORECAST_DAYS = 30

/**
 * Reviews falling due on each of the next `days` study days, today first.
 * Overdue cards, and every learning card, count as today.
 */
export function forecast(
  cards: readonly StoredCard[],
  scope: StudyScope,
  now: number,
  days = FORECAST_DAYS,
): number[] {
  const today = studyDayNumber(now)
  const counts = Array.from({ length: days }, () => 0)
  for (const card of startedCards(cards, scope)) {
    const offset = card.state === State.Review ? Math.max(0, studyDayNumber(card.due) - today) : 0
    if (offset < days) counts[offset] = (counts[offset] ?? 0) + 1
  }
  return counts
}

export interface DeckProgress {
  /** Studiable words in the deck. */
  total: number
  /** Words answered at least once in some enabled direction. */
  seen: number
  /** Words mature in every enabled direction. */
  mature: number
}

export function deckProgress(
  deckWordIds: readonly string[],
  cards: readonly StoredCard[],
  scope: StudyScope,
): DeckProgress {
  const words = new Set(deckWordIds.filter((wordId) => scope.studiable.has(wordId)))
  const seen = new Set<string>()
  const matureCards = new Map<string, number>()
  for (const card of startedCards(cards, scope)) {
    if (!words.has(card.wordId)) continue
    seen.add(card.wordId)
    if (isMature(card)) matureCards.set(card.wordId, (matureCards.get(card.wordId) ?? 0) + 1)
  }
  let mature = 0
  for (const count of matureCards.values()) {
    if (count === scope.directions.length) mature += 1
  }
  return { total: words.size, seen: seen.size, mature }
}
