import { useCallback, useId, useRef } from 'react'
import { CloseIcon, EyeIcon, EyeOffIcon } from '../../components/icons.tsx'
import LevelBadge from '../../components/LevelBadge.tsx'
import Modal from '../../components/Modal.tsx'
import SpeakerButton from '../../components/SpeakerButton.tsx'
import { useT, type TranslationKey } from '../../i18n/index.ts'
import { useSpeech } from '../../lib/speech/useSpeech.ts'
import type { DisplayEntry } from '../../lib/translations/displayEntry.ts'
import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import StatusIcons from './StatusIcons.tsx'
import StudyInfo from './StudyInfo.tsx'
import TranslationSection from './TranslationSection.tsx'

interface WordPanelProps {
  word: VocabEntry
  /** What is shown for the word; undefined while it awaits translation. */
  entry: DisplayEntry | undefined
  /** The shipped translation, and the user's edit on top of it. */
  shipped: TranslationEntry | undefined
  edit: WordEdit | undefined
  ignored: boolean
  onToggleIgnore: (wordId: string, ignore: boolean) => void
  onClose: () => void
}

function Field({ label, value, lang }: { label: string; value: string; lang?: 'en' | 'th' }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd lang={lang} className="break-words">
        {value}
      </dd>
    </div>
  )
}

/** Everything about one word. Full screen on mobile, a side panel on desktop. */
export default function WordPanel({
  word,
  entry,
  shipped,
  edit,
  ignored,
  onToggleIgnore,
  onClose,
}: WordPanelProps) {
  const t = useT()
  const dirty = useRef(false)
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value
  }, [])
  const close = () => {
    if (!dirty.current || window.confirm(t('edit.discardConfirm'))) onClose()
  }
  const titleId = useId()
  const speech = useSpeech()
  const posNames = word.pos.map((pos) => {
    const key: TranslationKey = `pos.${pos}`
    return t(key)
  })

  return (
    <Modal labelledBy={titleId} onClose={close} variant="panel">
      <div className="space-y-5 pb-8">
        <header className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1">
              <h2 id={titleId} lang="en" className="text-3xl font-semibold break-words">
                {word.word}
              </h2>
              {speech.supported && <SpeakerButton word={word.word} onSpeak={speech.speak} />}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
              <span>{posNames.join(' · ')}</span>
              <LevelBadge level={word.level} />
              <StatusIcons
                verified={entry?.verified === true}
                edited={edit !== undefined}
                awaiting={entry === undefined}
                ignored={ignored}
              />
            </div>
          </div>
          <button
            type="button"
            data-autofocus
            onClick={close}
            aria-label={t('word.close')}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            <CloseIcon />
          </button>
        </header>

        <TranslationSection
          wordId={word.id}
          shipped={shipped}
          edit={edit}
          onDirtyChange={setDirty}
        />

        <div className="space-y-1">
          <button
            type="button"
            onClick={() => {
              onToggleIgnore(word.id, !ignored)
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {ignored ? <EyeIcon /> : <EyeOffIcon />}
            {t(ignored ? 'ignore.undo' : 'ignore.action')}
          </button>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t('ignore.hint')}</p>
        </div>

        <section className="space-y-2">
          <h3 className="font-semibold">{t('word.study')}</h3>
          <StudyInfo wordId={word.id} />
        </section>

        <dl className="space-y-2 text-sm">
          <Field label={t('word.list')} value={`Oxford ${word.list}`} />
          <Field label={t('word.level')} value={word.level} />
          <Field label={t('word.pos')} value={posNames.join(' · ')} />
          <Field label={t('word.note')} value={word.note ?? '—'} lang="en" />
          {word.flags.length > 0 && <Field label={t('word.flags')} value={word.flags.join(', ')} />}
          <Field label={t('word.id')} value={word.id} />
        </dl>
      </div>
    </Modal>
  )
}
