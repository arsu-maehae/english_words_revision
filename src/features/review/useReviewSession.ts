import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { reviewRepo } from '../../db/index.ts'
import { cardKey } from '../../db/mappers.ts'
import {
  buildQueue,
  wordIdOfCard,
  type QueueItem,
  type QueueKind,
} from '../../lib/queue/buildQueue.ts'
import { getDailyUsage } from '../../lib/queue/dailyUsage.ts'
import {
  createSession,
  popAnswer,
  recordAnswer,
  sessionStats,
  type SessionState,
} from '../../lib/review/session.ts'
import {
  capReviewDuration,
  newStoredCard,
  previewIntervals,
  rate,
  schedulerConfig,
  type Grade,
  type IntervalPreview,
} from '../../lib/scheduler/scheduler.ts'
import { getDisplayEntry, type DisplayEntry } from '../../lib/translations/displayEntry.ts'
import type { LoadedTranslations } from '../../lib/translations/validateTranslations.ts'
import type { LoadedVocab } from '../../lib/vocab/validateVocab.ts'
import type { Direction, StoredCard } from '../../types/card.ts'
import type { Deck } from '../../types/deck.ts'
import type { ReviewLogEntry } from '../../types/review.ts'
import type { Settings } from '../../types/settings.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import type { WordEdit } from '../../types/translation.ts'

/** Everything the session needs, loaded once when the screen opens. */
export interface ReviewData {
  deck: Deck
  deckWordIds: readonly string[]
  vocab: LoadedVocab
  translations: LoadedTranslations
  edits: readonly WordEdit[]
  ignored: ReadonlySet<string>
  settings: Settings
  cards: readonly StoredCard[]
  /** Review logs of the current study day. */
  todayLogs: readonly ReviewLogEntry[]
}

/** The card on screen. */
interface Current {
  item: QueueItem
  /** When it appeared (epoch ms): the start of the measured duration. */
  shownAt: number
  revealed: boolean
}

export type SessionPhase =
  /** A card is on screen. */
  | 'card'
  /** A learning card comes due later today, too far off to show yet. */
  | 'wait'
  /** Done for today: this deck was studied and no learning card is left. */
  | 'done'
  /** Nothing to study here today, and nothing was studied. */
  | 'empty'

export interface CardView {
  word: VocabEntry
  entry: DisplayEntry
  direction: Direction
  kind: QueueKind
  revealed: boolean
  /** Interval until each rating's next due time, in ms. */
  intervals: IntervalPreview
}

/** How often the clock is refreshed, so a waiting learning card comes due on screen. */
const TICK_MS = 5000

/**
 * The review session: which card is on screen, answering, undoing, and the
 * queue that is REBUILT from the session's own state after every answer (so a
 * learning card due in a few minutes comes back). Every answer is saved to
 * IndexedDB before the screen moves on, so leaving mid-session loses nothing.
 */
export function useReviewSession(data: ReviewData) {
  const { deck, deckWordIds, vocab, translations, edits, ignored, settings } = data
  const config = useMemo(() => schedulerConfig(settings), [settings])
  const editsById = useMemo(() => new Map(edits.map((edit) => [edit.wordId, edit])), [edits])

  const makeQueue = useCallback(
    (state: SessionState, at: number) =>
      buildQueue({
        deckWordIds,
        vocab,
        cards: state.cards,
        translations,
        edits: editsById,
        ignored,
        settings,
        todayLogs: state.logs,
        now: at,
      }),
    [deckWordIds, vocab, translations, editsById, ignored, settings],
  )

  /** The first card of the queue, or null when there is nothing to show. */
  const pickNext = useCallback(
    (state: SessionState, at: number): Current | null => {
      const item = makeQueue(state, at).items[0]
      return item === undefined ? null : { item, shownAt: at, revealed: false }
    },
    [makeQueue],
  )

  const [session, setSession] = useState(() => createSession(data.cards, data.todayLogs))
  const [now, setNow] = useState(() => Date.now())
  const [current, setCurrent] = useState<Current | null>(() =>
    pickNext(createSession(data.cards, data.todayLogs), Date.now()),
  )
  const [saveFailed, setSaveFailed] = useState(false)
  /**
   * Set while an answer or undo is being saved AND until the screen shows the
   * result. A press in between would still see the old card and answer it twice.
   */
  const busy = useRef(false)
  useEffect(() => {
    busy.current = false
  }, [session])

  useEffect(() => {
    const id = setInterval(() => {
      setNow(Date.now())
    }, TICK_MS)
    return () => {
      clearInterval(id)
    }
  }, [])

  const queue = useMemo(() => makeQueue(session, now), [makeQueue, session, now])
  // A learning card can reach the learn-ahead window while nothing is on screen: show it.
  const firstQueued = queue.items[0]
  if (current === null && firstQueued !== undefined) {
    setCurrent({ item: firstQueued, shownAt: now, revealed: false })
  }

  const remaining = useMemo(() => {
    const items = [...queue.items]
    // A card studied early (or brought back by undo) may not be in the queue; it still counts.
    const onScreen = current?.item
    if (
      onScreen !== undefined &&
      !items.some((i) => i.wordId === onScreen.wordId && i.direction === onScreen.direction)
    ) {
      items.push(onScreen)
    }
    return {
      new: items.filter((i) => i.kind === 'new').length,
      learning: items.filter((i) => i.kind === 'learning').length,
      review: items.filter((i) => i.kind === 'review').length,
    }
  }, [queue, current])
  const stats = sessionStats(session)

  const usage = useMemo(() => getDailyUsage(session.logs, now), [session.logs, now])
  const studiedThisDeck = useMemo(() => {
    const inDeck = new Set(deckWordIds)
    return [...usage.studiedCards].some((id) => inDeck.has(wordIdOfCard(id)))
  }, [usage, deckWordIds])

  // --- What is on screen ---------------------------------------------------
  const view = useMemo<CardView | null>(() => {
    if (current === null) return null
    const word = vocab.byId.get(current.item.wordId)
    const entry = getDisplayEntry(current.item.wordId, { translations, edits: editsById })
    if (word === undefined || entry === undefined) return null
    const { wordId, direction } = current.item
    const stored = session.cards.find((c) => c.id === cardKey(wordId, direction))
    // The ticking clock, not just shownAt: elapsed days change while a card waits on screen.
    const previewAt = Math.max(now, current.shownAt)
    const base = stored ?? newStoredCard(wordId, direction, previewAt)
    const due = previewIntervals(base, previewAt, config)
    const intervals: IntervalPreview = {
      1: due[1] - previewAt,
      2: due[2] - previewAt,
      3: due[3] - previewAt,
      4: due[4] - previewAt,
    }
    return {
      word,
      entry,
      direction,
      kind: current.item.kind,
      revealed: current.revealed,
      intervals,
    }
  }, [current, now, vocab, translations, editsById, session.cards, config])

  // --- Phase ---------------------------------------------------------------
  let phase: SessionPhase
  if (current !== null && view !== null) phase = 'card'
  else if (queue.nextLearning !== undefined) phase = 'wait'
  else phase = studiedThisDeck ? 'done' : 'empty'

  const waitMs = queue.nextLearning === undefined ? 0 : queue.nextLearning.dueAt - now

  // --- Actions -------------------------------------------------------------
  const reveal = useCallback(() => {
    setCurrent((c) => (c !== null && !c.revealed ? { ...c, revealed: true } : c))
  }, [])

  const answer = useCallback(
    async (grade: Grade) => {
      if (busy.current || !current?.revealed) return
      busy.current = true
      try {
        const at = Date.now()
        const { wordId, direction, kind } = current.item
        const cardId = cardKey(wordId, direction)
        const previousCard = session.cards.find((c) => c.id === cardId)
        const base = previousCard ?? newStoredCard(wordId, direction, at)
        const durationMs = capReviewDuration(at - current.shownAt)
        const result = rate(base, grade, at, config, durationMs)
        const logId = await reviewRepo.saveReview(result.card, result.log)
        const next = recordAnswer(session, {
          card: result.card,
          log: { ...result.log, id: logId },
          entry: { cardId, wordId, direction, kind, previousCard, logId },
        })
        setSession(next)
        setNow(at)
        setCurrent(pickNext(next, at))
        setSaveFailed(false)
      } catch {
        setSaveFailed(true)
        busy.current = false // nothing changed, so a retry is safe
      }
    },
    [current, session, config, pickNext],
  )

  const undo = useCallback(async () => {
    if (busy.current) return
    const popped = popAnswer(session)
    if (popped === undefined) return
    busy.current = true
    try {
      const { entry } = popped
      await reviewRepo.undoReview({
        cardId: entry.cardId,
        previousCard: entry.previousCard,
        logId: entry.logId,
      })
      const at = Date.now()
      setSession(popped.state)
      setNow(at)
      // Show the undone card again, answer already revealed.
      setCurrent({
        item: { wordId: entry.wordId, direction: entry.direction, kind: entry.kind },
        shownAt: at,
        revealed: true,
      })
      setSaveFailed(false)
    } catch {
      setSaveFailed(true)
      busy.current = false
    }
  }, [session])

  /** From the "next card in …" screen: study the waiting learning card early. */
  const studyAhead = useCallback(() => {
    const item = queue.nextLearning?.item
    if (item === undefined) return
    const at = Date.now()
    setNow(at)
    setCurrent({ item, shownAt: at, revealed: false })
  }, [queue])

  return {
    deck,
    phase,
    view,
    remaining,
    stats,
    today: { cards: usage.studiedCards.size, timeMs: usage.timeMs },
    now,
    canUndo: session.answered.length > 0,
    saveFailed,
    awaitingTranslation: queue.counts.awaitingTranslation,
    totalWords: deckWordIds.length,
    ignoredWords: queue.counts.ignored,
    waitMs,
    reveal,
    answer,
    undo,
    studyAhead,
  }
}
