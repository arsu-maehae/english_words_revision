import type { StoredCard } from '../../types/card.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { QueueKind } from '../queue/buildQueue.ts'

/** One answer given in this session, with everything needed to take it back. */
export interface AnsweredEntry {
  cardId: string
  wordId: string
  direction: StoredCard['direction']
  /** What the card was in the queue as: new / learning / review. */
  kind: QueueKind
  /** The card before the answer; undefined if the answer created it. */
  previousCard: StoredCard | undefined
  /** Id of the review log row the answer added. */
  logId: number
  /** Time the card was on screen (ms, capped), for "time spent". */
  durationMs: number
}

/**
 * The session's own copy of the data the queue is built from, kept in step
 * with what has been saved to IndexedDB. Rebuilding the queue from this after
 * every answer is what makes a learning card come back a few minutes later.
 */
export interface SessionState {
  cards: readonly StoredCard[]
  /** Review logs of the current study day: those loaded plus this session's. */
  logs: readonly ReviewLogEntry[]
  /** This session's answers, oldest first. Undo pops the last one. */
  answered: readonly AnsweredEntry[]
}

export function createSession(
  cards: readonly StoredCard[],
  logs: readonly ReviewLogEntry[],
): SessionState {
  return { cards, logs, answered: [] }
}

const withoutCard = (cards: readonly StoredCard[], id: string) => cards.filter((c) => c.id !== id)

/** Record a saved answer: the card replaces its old version and the log joins today's. */
export function recordAnswer(
  state: SessionState,
  answer: { card: StoredCard; log: ReviewLogEntry; entry: AnsweredEntry },
): SessionState {
  return {
    cards: [...withoutCard(state.cards, answer.card.id), answer.card],
    logs: [...state.logs, answer.log],
    answered: [...state.answered, answer.entry],
  }
}

/**
 * Take back the last answer. Returns the new state and the entry that was
 * undone, or undefined if there is nothing to undo. The card goes back exactly
 * as it was (or disappears if the answer created it) and its log is removed.
 */
export function popAnswer(
  state: SessionState,
): { state: SessionState; entry: AnsweredEntry } | undefined {
  const entry = state.answered.at(-1)
  if (entry === undefined) return undefined
  const rest = withoutCard(state.cards, entry.cardId)
  return {
    entry,
    state: {
      cards: entry.previousCard === undefined ? rest : [...rest, entry.previousCard],
      logs: state.logs.filter((log) => log.id !== entry.logId),
      answered: state.answered.slice(0, -1),
    },
  }
}

export interface SessionStats {
  /** Answers given and not undone. */
  studied: number
  /** Sum of the capped on-screen times, in ms. */
  timeMs: number
}

export function sessionStats(state: SessionState): SessionStats {
  return {
    studied: state.answered.length,
    timeMs: state.answered.reduce((sum, entry) => sum + entry.durationMs, 0),
  }
}
