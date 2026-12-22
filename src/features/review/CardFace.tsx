import AlsoForms from '../../components/AlsoForms.tsx'
import LevelBadge from '../../components/LevelBadge.tsx'
import SpeakerButton from '../../components/SpeakerButton.tsx'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { highlightExample } from '../../lib/review/highlight.ts'
import { shownForm, spokenForm } from '../../lib/vocab/forms.ts'
import { meaningHints } from '../../lib/vocab/listName.ts'
import type { PartOfSpeech } from '../../types/vocab.ts'
import type { CardView } from './useReviewSession.ts'

const posKey = (pos: PartOfSpeech): TranslationKey => `pos.${pos}`

interface HighlightedExampleProps {
  text: string
  headword: string
  /** The exact words to highlight, when the translation names them. */
  mark: string | undefined
}

function HighlightedExample({ text, headword, mark }: HighlightedExampleProps) {
  return (
    <p lang="en" className="text-lg leading-snug">
      {highlightExample(text, headword, mark).map((part, i) =>
        part.highlight ? (
          <mark
            key={i}
            className="rounded bg-yellow-200 px-0.5 font-semibold text-slate-900 dark:bg-yellow-500/40 dark:text-yellow-50"
          >
            {part.text}
          </mark>
        ) : (
          <span key={i}>{part.text}</span>
        ),
      )}
    </p>
  )
}

interface CardFaceProps {
  view: CardView
  /** Undefined when speech is unsupported: the speaker button is then hidden. */
  onSpeak: ((text: string) => void) | undefined
  /** Tapping the card before the answer is shown reveals it. */
  onReveal: () => void
}

/**
 * The card: the front (always), and below it the answer once revealed. The
 * answer sits in an aria-live region so screen readers announce it.
 */
export default function CardFace({ view, onSpeak, onReveal }: CardFaceProps) {
  const t = useT()
  const { word, entry, direction, revealed } = view
  const english = direction === 'en-th'

  const meta = (
    <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
      <span>{word.pos.map((pos) => t(posKey(pos))).join(' · ')}</span>
      {word.level !== undefined && <LevelBadge level={word.level} />}
    </p>
  )
  const shown = shownForm(word)
  const hints = meaningHints(word)
  const note = hints.length > 0 && (
    <p lang="en" className="text-sm text-slate-500 italic dark:text-slate-400">
      ({hints.join(' · ')})
    </p>
  )
  // The spacer balances the speaker button, so the word itself is centred. It
  // gives way first when a long word needs the room.
  const englishWord = (
    <div className="space-y-1">
      <div className="flex items-center justify-center gap-1">
        {onSpeak && <span aria-hidden="true" className="w-11 shrink-[999]" />}
        <p lang="en" className="min-w-0 text-4xl font-semibold break-words">
          {shown}
        </p>
        {onSpeak && <SpeakerButton word={shown} speech={spokenForm(word)} onSpeak={onSpeak} />}
      </div>
      <AlsoForms forms={word.also} />
    </div>
  )

  return (
    <div
      onClick={revealed ? undefined : onReveal}
      className={[
        'flex min-h-72 flex-col items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900',
        revealed ? '' : 'cursor-pointer',
      ].join(' ')}
    >
      {/* Front */}
      {english ? (
        <>
          {englishWord}
          {meta}
          {note}
        </>
      ) : (
        <>
          <p lang="th" className="text-3xl leading-snug font-semibold break-words">
            {entry.thai}
          </p>
          {meta}
        </>
      )}

      {/* Back */}
      <div aria-live="polite" className="w-full">
        {revealed && (
          <div className="reveal mt-2 space-y-3 border-t border-slate-200 pt-4 dark:border-slate-700">
            {english ? (
              <p lang="th" className="text-2xl leading-snug font-semibold">
                {entry.thai}
              </p>
            ) : (
              <>
                {englishWord}
                {note}
              </>
            )}
            {entry.exampleEn !== undefined && (
              <HighlightedExample
                text={entry.exampleEn}
                headword={shown}
                mark={entry.exampleMark}
              />
            )}
            {entry.exampleTh !== undefined && (
              <p lang="th" className="text-base leading-snug text-slate-600 dark:text-slate-300">
                {entry.exampleTh}
              </p>
            )}
            {entry.verified && (
              <p className="text-xs font-medium text-green-700 dark:text-green-400">
                {t('review.verified')}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
