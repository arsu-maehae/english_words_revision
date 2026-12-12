import { useEffect } from 'react'
import { Rating } from 'ts-fsrs'
import { useT } from '../../i18n/index.ts'
import { GRADES } from '../../lib/scheduler/scheduler.ts'
import { useSpeech } from '../../lib/speech/useSpeech.ts'
import CardFace from './CardFace.tsx'
import RatingBar from './RatingBar.tsx'
import SessionEnd from './SessionEnd.tsx'
import SessionHeader from './SessionHeader.tsx'
import { useReviewSession, type ReviewData } from './useReviewSession.ts'

const isTextField = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

/**
 * The review screen for one deck. Keyboard: Space or Enter shows the answer;
 * 1-4 rate; Space rates Good once the answer is shown; Ctrl/Cmd+Z undoes.
 */
export default function ReviewSession({ data }: { data: ReviewData }) {
  const t = useT()
  const session = useReviewSession(data)
  const speech = useSpeech()
  const { phase, view, reveal, answer, undo } = session
  const revealed = view?.revealed === true

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const meta = event.metaKey || event.ctrlKey
      if (meta && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'z') {
        if (isTextField(event.target)) return
        event.preventDefault()
        void undo()
        return
      }
      if (meta || event.altKey || event.repeat || isTextField(event.target)) return
      if (phase !== 'card') return

      const target = event.target instanceof HTMLElement ? event.target : null
      const onRatingButton = target?.closest('[data-rating]') != null
      if (event.key === ' ' || event.key === 'Enter') {
        // Let a focused control (speaker, "Show answer", links) do its own thing.
        if (target?.closest('button, a') != null && !onRatingButton) return
        event.preventDefault()
        if (onRatingButton) target.blur() // so the key-up can't "click" it a second time
        if (!revealed) reveal()
        else if (event.key === ' ') void answer(Rating.Good)
        return
      }
      const grade = GRADES[Number(event.key) - 1]
      if (revealed && /^[1-4]$/.test(event.key) && grade !== undefined) {
        event.preventDefault()
        if (onRatingButton) target.blur()
        void answer(grade)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [phase, revealed, reveal, answer, undo])

  return (
    <div className="space-y-4 pb-24 md:pb-0">
      <SessionHeader
        deckName={session.deck.name}
        remaining={session.remaining}
        answers={session.stats.answers}
        currentKind={view?.kind}
        canUndo={session.canUndo}
        showUndo={session.phase !== 'empty'}
        onUndo={() => {
          void undo()
        }}
      />

      {session.saveFailed && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200"
        >
          {t('review.saveError')}
        </p>
      )}

      {phase === 'card' && view !== null ? (
        <>
          <CardFace
            view={view}
            onSpeak={speech.supported ? speech.speak : undefined}
            onReveal={reveal}
          />
          {!revealed && (
            <button
              type="button"
              onClick={reveal}
              className="w-full rounded-xl bg-indigo-600 px-6 py-4 text-lg font-medium text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {t('review.showAnswer')}
              <kbd className="ml-3 hidden rounded bg-black/20 px-2 py-0.5 text-xs md:inline">
                Space
              </kbd>
            </button>
          )}
          <RatingBar
            intervals={view.intervals}
            enabled={revealed}
            onRate={(grade) => {
              void answer(grade)
            }}
          />
        </>
      ) : (
        <SessionEnd
          phase={phase === 'card' ? 'empty' : phase}
          today={session.today}
          sessionCards={session.stats.cards}
          waitMs={session.waitMs}
          awaitingTranslation={session.awaitingTranslation}
          noWords={session.totalWords === 0}
          allIgnored={session.totalWords > 0 && session.ignoredWords === session.totalWords}
          allUntranslated={
            session.awaitingTranslation > 0 &&
            session.awaitingTranslation === session.totalWords - session.ignoredWords
          }
          onStudyNow={session.studyAhead}
        />
      )}
    </div>
  )
}
