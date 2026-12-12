import { State } from 'ts-fsrs'
import type { Direction, StoredCard } from '../../types/card.ts'
import type { Settings } from '../../types/settings.ts'
import type { WordEdit } from '../../types/translation.ts'
import { getDisplayEntry } from '../translations/displayEntry.ts'
import type { LoadedTranslations } from '../translations/validateTranslations.ts'
import { getNextStudyDayStart } from '../time/studyDay.ts'
import type { LoadedVocab } from '../vocab/validateVocab.ts'
import { getDailyUsage, type UsageLog } from './dailyUsage.ts'
import { compareNewCardOrder } from './newCardOrder.ts'

/** How far ahead (ms) a learning card may be shown when nothing else is due. Anki's default: 20 minutes. */
export const LEARN_AHEAD_MS = 20 * 60_000

export type QueueKind = 'learning' | 'review' | 'new'

export interface QueueItem {
  wordId: string
  direction: Direction
  kind: QueueKind
}

export interface QueueInput {
  /** Words of the deck being studied. Duplicates are ignored. */
  deckWordIds: readonly string[]
  vocab: Pick<LoadedVocab, 'byId'>
  /** Stored cards. Cards of other decks, or of directions that are switched off, are ignored. */
  cards: readonly StoredCard[]
  translations: Pick<LoadedTranslations, 'getTranslation'>
  /** The user's word edits, which count as a translation too. */
  edits?: ReadonlyMap<string, WordEdit>
  /** Words the user doesn't want to study. Their cards are left untouched. */
  ignored?: ReadonlySet<string>
  settings: Pick<Settings, 'newCardsPerDay' | 'maxReviewsPerDay' | 'directions'>
  /** Review logs since the study day began. Older ones are ignored. */
  todayLogs: readonly UsageLog[]
  /** Epoch ms. */
  now: number
}

export interface QueueCounts {
  new: number
  learning: number
  review: number
  /** Deck words (not cards) that have no translation yet, so they are left out. */
  awaitingTranslation: number
  /** Deck words the user ignores, translated or not. */
  ignored: number
}

export interface QueueResult {
  /** In study order: learning, then review, then new. */
  items: QueueItem[]
  counts: QueueCounts
  /** The learning cards in `items` are due later, but within the learn-ahead window. */
  learnAhead: boolean
  /**
   * When the next card outside `items` falls due (epoch ms), for a "come back
   * later" screen. undefined if no started card is waiting for a due date.
   */
  nextDueAt: number | undefined
  /**
   * The learning card to wait for: the soonest one not in `items` that falls
   * due before the next study day. While there is one, the day isn't done.
   */
  nextLearning: { item: QueueItem; dueAt: number } | undefined
  /** Cards that were due or available but held back by today's limits. */
  heldBack: { reviews: number; newCards: number }
}

const isLearning = (card: StoredCard) =>
  card.state === State.Learning || card.state === State.Relearning

/** wordId of a card id (`${wordId}:${direction}`). */
export const wordIdOfCard = (cardId: string) => cardId.slice(0, cardId.lastIndexOf(':'))

const byDueThenId = (a: StoredCard, b: StoredCard) =>
  a.due - b.due || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)

/**
 * Build the study queue for one deck. Pure: everything it needs is passed in.
 *
 * Rules:
 * - An ignored word is left out of every list (new, learning, review) and
 *   counted in `counts.ignored` only.
 * - A word with no translation (shipped or user-edited) is left out entirely
 *   and counted in `counts.awaitingTranslation`.
 * - Order: due learning/relearning cards, then due review cards, then new cards.
 * - Learning and relearning cards are due at their exact time (due <= now).
 *   Review cards are due for the whole study day: due before the next 04:00.
 *   (A card due tomorrow 09:30 is shown when you study tomorrow at 09:00.)
 * - Review cards shown <= maxReviewsPerDay minus reviews already done today
 *   (log rows whose state was Review). New cards shown <= newCardsPerDay minus
 *   cards introduced today (log rows whose state was New). Learning cards
 *   are never limited.
 * - New cards come in a stable pseudo-random order (hash of the word id).
 * - Two new cards with the same headword are never introduced on the same
 *   study day, and neither are both directions of one word. The later one
 *   waits for another day.
 * - Learn-ahead: if nothing else is queued, a learning card due within
 *   20 minutes is shown early.
 * - A learning card due later than that, but before the next 04:00, is not
 *   queued; it is reported as `nextLearning`.
 */
export function buildQueue(input: QueueInput): QueueResult {
  const { vocab, cards, settings, now } = input
  const edits = input.edits ?? new Map<string, WordEdit>()
  const directionOrder = new Set(settings.directions)

  // --- Words: unique, not ignored, translated or not ----------------------
  const allWords = [...new Set(input.deckWordIds)]
  const deckWords = allWords.filter((wordId) => input.ignored?.has(wordId) !== true)
  const translated = new Set<string>()
  for (const wordId of deckWords) {
    if (getDisplayEntry(wordId, { translations: input.translations, edits }) !== undefined) {
      translated.add(wordId)
    }
  }
  const awaitingTranslation = deckWords.length - translated.size

  // --- Today's activity ---------------------------------------------------
  const usage = getDailyUsage(input.todayLogs, now)
  const introducedCards = usage.introducedCards
  const reviewsDone = usage.reviewsDone
  const newAllowed = Math.max(0, settings.newCardsPerDay - introducedCards.size)
  const reviewsAllowed = Math.max(0, settings.maxReviewsPerDay - reviewsDone)

  // --- Started cards of this deck and the enabled directions --------------
  const started: StoredCard[] = []
  for (const card of cards) {
    if (
      translated.has(card.wordId) &&
      directionOrder.has(card.direction) &&
      card.state !== State.New
    ) {
      started.push(card)
    }
  }

  const learningDue = started.filter((c) => isLearning(c) && c.due <= now).sort(byDueThenId)
  const nextDayStart = getNextStudyDayStart(now)
  const reviewDueAll = started
    .filter((c) => c.state === State.Review && c.due < nextDayStart)
    .sort(byDueThenId)
  const reviewDue = reviewDueAll.slice(0, reviewsAllowed)

  // --- New cards ----------------------------------------------------------
  const headwordOf = (wordId: string) =>
    (vocab.byId.get(wordId)?.word ?? wordId).trim().toLowerCase()
  const blockedWords = new Set<string>()
  const blockedHeadwords = new Set<string>()
  for (const cardId of introducedCards) {
    const wordId = wordIdOfCard(cardId)
    blockedWords.add(wordId)
    blockedHeadwords.add(headwordOf(wordId))
  }

  const startedIds = new Set(started.map((c) => c.id))
  const orderedWords = [...translated].sort(compareNewCardOrder)
  const directions = [...directionOrder]
  const candidates: { wordId: string; direction: Direction }[] = []
  for (const wordId of orderedWords) {
    for (const direction of directions) {
      // New = no started card yet (no row, or a row still in State.New).
      if (!startedIds.has(`${wordId}:${direction}`)) candidates.push({ wordId, direction })
    }
  }

  const newItems: QueueItem[] = []
  let newHeldBack = 0
  for (const { wordId, direction } of candidates) {
    const headword = headwordOf(wordId)
    if (blockedWords.has(wordId) || blockedHeadwords.has(headword)) continue // waits for another day
    if (newItems.length >= newAllowed) {
      newHeldBack += 1
      continue
    }
    newItems.push({ wordId, direction, kind: 'new' })
    blockedWords.add(wordId)
    blockedHeadwords.add(headword)
  }

  // --- Assemble -----------------------------------------------------------
  const toItem =
    (kind: QueueKind) =>
    (c: StoredCard): QueueItem => ({
      wordId: c.wordId,
      direction: c.direction,
      kind,
    })
  const items: QueueItem[] = [
    ...learningDue.map(toItem('learning')),
    ...reviewDue.map(toItem('review')),
    ...newItems,
  ]

  let learnAhead = false
  const queued = new Set(items.map((i) => `${i.wordId}:${i.direction}`))
  if (items.length === 0) {
    const ahead = started
      .filter((c) => isLearning(c) && c.due > now && c.due <= now + LEARN_AHEAD_MS)
      .sort(byDueThenId)
    if (ahead.length > 0) {
      learnAhead = true
      for (const card of ahead) {
        items.push(toItem('learning')(card))
        queued.add(card.id)
      }
    }
  }

  let nextDueAt: number | undefined
  for (const card of started) {
    if (
      card.due > now &&
      !queued.has(card.id) &&
      (nextDueAt === undefined || card.due < nextDueAt)
    ) {
      nextDueAt = card.due
    }
  }

  const waiting = started
    .filter((c) => isLearning(c) && c.due > now && c.due < nextDayStart && !queued.has(c.id))
    .sort(byDueThenId)[0]

  return {
    items,
    counts: {
      new: items.filter((i) => i.kind === 'new').length,
      learning: items.filter((i) => i.kind === 'learning').length,
      review: items.filter((i) => i.kind === 'review').length,
      awaitingTranslation,
      ignored: allWords.length - deckWords.length,
    },
    learnAhead,
    nextDueAt,
    nextLearning:
      waiting === undefined ? undefined : { item: toItem('learning')(waiting), dueAt: waiting.due },
    heldBack: { reviews: reviewDueAll.length - reviewDue.length, newCards: newHeldBack },
  }
}
