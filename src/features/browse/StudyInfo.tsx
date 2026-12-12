import { useLiveQuery } from 'dexie-react-hooks'
import { State } from 'ts-fsrs'
import { cardRepo, reviewLogRepo } from '../../db/index.ts'
import { cardKey } from '../../db/mappers.ts'
import { formatNumber, useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import { DIRECTIONS } from '../../types/card.ts'

const STATE_KEYS: Record<State, TranslationKey> = {
  [State.New]: 'word.state.new',
  [State.Learning]: 'word.state.learning',
  [State.Review]: 'word.state.review',
  [State.Relearning]: 'word.state.relearning',
}

/** The word's study progress, one block per direction. */
export default function StudyInfo({ wordId }: { wordId: string }) {
  const t = useT()
  const language = useUiLanguage()
  const info = useLiveQuery(
    () =>
      Promise.all(
        DIRECTIONS.map(async (direction) => ({
          wordId,
          direction,
          card: await cardRepo.getCard(wordId, direction),
          history: await reviewLogRepo.countByCard(cardKey(wordId, direction)),
        })),
      ),
    [wordId],
  )
  // While another word's numbers are still cached, show nothing rather than the wrong ones.
  if (info?.every((row) => row.wordId === wordId) !== true) return null

  const dueText = (due: number) =>
    new Date(due).toLocaleString(language === 'th' ? 'th-TH' : 'en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    })

  return (
    <div className="grid grid-cols-2 gap-3">
      {info.map(({ direction, card, history }) => {
        const started = card !== undefined && card.state !== State.New
        const rows: [TranslationKey, string][] = [
          ['word.state', t(card === undefined ? 'word.state.notStarted' : STATE_KEYS[card.state])],
          ['word.due', started ? dueText(card.due) : '—'],
          ['word.reps', String(formatNumber(card?.reps ?? 0, language))],
          ['word.lapses', String(formatNumber(card?.lapses ?? 0, language))],
          ['word.history', String(formatNumber(history, language))],
        ]
        const directionKey: TranslationKey = `word.direction.${direction}`
        return (
          <section
            key={direction}
            aria-label={t(directionKey)}
            className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"
          >
            <h4 className="text-sm font-medium">{t(directionKey)}</h4>
            <dl className="mt-2 space-y-1 text-sm">
              {rows.map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">{t(label)}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        )
      })}
    </div>
  )
}
