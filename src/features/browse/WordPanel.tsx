import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useBlocker, type BlockerFunction } from 'react-router-dom'
import { CloseIcon, EyeIcon, EyeOffIcon } from '../../components/icons.tsx'
import LevelBadge from '../../components/LevelBadge.tsx'
import Modal from '../../components/Modal.tsx'
import AlsoForms from '../../components/AlsoForms.tsx'
import SpeakerButton from '../../components/SpeakerButton.tsx'
import { formatNumber, useT, useUiLanguage, type TranslationKey } from '../../i18n/index.ts'
import { useSpeech } from '../../lib/speech/useSpeech.ts'
import type { DisplayEntry } from '../../lib/translations/displayEntry.ts'
import type { TranslationEntry, WordEdit } from '../../types/translation.ts'
import { shownForm, spokenForm } from '../../lib/vocab/forms.ts'
import type { VocabEntry } from '../../types/vocab.ts'
import StatusIcons from './StatusIcons.tsx'
import StudyInfo from './StudyInfo.tsx'
import TranslationSection from './TranslationSection.tsx'

interface WordPanelProps {
  word: VocabEntry
  /** How the word's list is called. */
  listLabel: string
  /** What is shown for the word; undefined while it awaits translation. */
  entry: DisplayEntry | undefined
  /** The shipped translation, and the user's edit on top of it. */
  shipped: TranslationEntry | undefined
  edit: WordEdit | undefined
  ignored: boolean
  /** Where this word is (from 0) in the list being browsed. Absent if it isn't in it. */
  position: { index: number; total: number } | undefined
  onStep: (delta: -1 | 1) => void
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

const wordOf = (location: { search: string }) => new URLSearchParams(location.search).get('word')

/** Keys pressed in these belong to them, not to the panel's shortcuts. */
const isField = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select') !== null

const stepButton =
  'min-h-11 rounded-lg px-3 text-sm font-medium text-indigo-600 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-600 disabled:text-slate-400 disabled:hover:bg-transparent dark:text-indigo-400 dark:hover:bg-slate-800 dark:disabled:text-slate-600'

/**
 * Everything about one word. Full screen on mobile, a side panel on desktop.
 * It stays open while you step through the list; only its contents change.
 */
export default function WordPanel({
  word,
  entry,
  shipped,
  edit,
  ignored,
  listLabel,
  position,
  onStep,
  onToggleIgnore,
  onClose,
}: WordPanelProps) {
  const t = useT()
  const language = useUiLanguage()
  const titleId = useId()
  const speech = useSpeech()
  const content = useRef<HTMLDivElement>(null)
  const dirty = useRef(false)
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value
  }, [])
  /** Set by "Save and next": the word after this one opens ready to edit. */
  const [savedFrom, setSavedFrom] = useState<string>()

  const hasPrevious = position !== undefined && position.index > 0
  const hasNext = position !== undefined && position.index < position.total - 1
  const step = useCallback(
    (delta: -1 | 1) => {
      setSavedFrom(undefined)
      onStep(delta)
    },
    [onStep],
  )

  // --- Unsaved changes ------------------------------------------------------
  // Every way of leaving this word is a navigation: Close, Escape, the backdrop,
  // Back, and Previous / Next. So one blocker guards them all.
  const leaves = useCallback<BlockerFunction>(
    ({ currentLocation, nextLocation }) =>
      dirty.current &&
      (currentLocation.pathname !== nextLocation.pathname ||
        wordOf(currentLocation) !== wordOf(nextLocation)),
    [],
  )
  const blocker = useBlocker(leaves)
  useEffect(() => {
    if (blocker.state !== 'blocked') return
    if (window.confirm(t('edit.discardConfirm'))) {
      dirty.current = false
      blocker.proceed()
    } else {
      blocker.reset()
    }
  }, [blocker, t])
  // Closing the tab or reloading: the browser shows its own warning.
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
    }
  }, [])

  // --- Previous / next ------------------------------------------------------
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (isField(event.target)) return
      // `code` too, so J and K still work with a Thai keyboard layout.
      const next = event.code === 'KeyJ' || event.key === 'j' || event.key === 'ArrowRight'
      const previous = event.code === 'KeyK' || event.key === 'k' || event.key === 'ArrowLeft'
      if ((next && !hasNext) || (previous && !hasPrevious) || (!next && !previous)) return
      event.preventDefault()
      step(next ? 1 : -1)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [hasNext, hasPrevious, step])
  // A new word starts at the top, and focus stays in the panel.
  useEffect(() => {
    const panel = content.current?.closest<HTMLElement>('[role="dialog"]')
    if (!panel) return
    panel.scrollTop = 0
    if (!panel.contains(document.activeElement)) panel.focus()
  }, [word.id])

  const posNames = word.pos.map((pos) => {
    const key: TranslationKey = `pos.${pos}`
    return t(key)
  })

  return (
    <Modal labelledBy={titleId} onClose={onClose} variant="panel">
      <div ref={content} className="space-y-5 pb-8">
        <header className="space-y-2">
          <div className="flex items-start gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <h2 id={titleId} lang="en" className="text-3xl font-semibold break-words">
                  {shownForm(word)}
                </h2>
                {speech.supported && (
                  <SpeakerButton
                    word={shownForm(word)}
                    speech={spokenForm(word)}
                    onSpeak={speech.speak}
                  />
                )}
              </div>
              <AlsoForms forms={word.also} />
              <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <span>{posNames.join(' · ')}</span>
                {word.level !== undefined && <LevelBadge level={word.level} />}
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
              onClick={onClose}
              aria-label={t('word.close')}
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-600 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <CloseIcon />
            </button>
          </div>
          {position && (
            <nav aria-label={t('word.stepper')} className="flex items-center justify-between gap-2">
              <button
                type="button"
                className={stepButton}
                disabled={!hasPrevious}
                title={t('word.previousKeys')}
                onClick={() => {
                  step(-1)
                }}
              >
                ‹ {t('common.previous')}
              </button>
              <span
                aria-live="polite"
                className="text-sm text-slate-500 tabular-nums dark:text-slate-400"
              >
                {t('word.position', {
                  index: formatNumber(position.index + 1, language),
                  total: formatNumber(position.total, language),
                })}
              </span>
              <button
                type="button"
                className={stepButton}
                disabled={!hasNext}
                title={t('word.nextKeys')}
                onClick={() => {
                  step(1)
                }}
              >
                {t('common.next')} ›
              </button>
            </nav>
          )}
        </header>

        <TranslationSection
          key={word.id}
          wordId={word.id}
          shipped={shipped}
          edit={edit}
          startEditing={savedFrom !== undefined && savedFrom !== word.id}
          onSaveAndNext={
            hasNext
              ? () => {
                  setSavedFrom(word.id)
                  onStep(1)
                }
              : undefined
          }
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
          <StudyInfo key={word.id} wordId={word.id} />
        </section>

        <dl className="space-y-2 text-sm">
          {word.word !== shownForm(word) && (
            <Field label={t('word.sourceForm')} value={word.word} lang="en" />
          )}
          <Field label={t('word.list')} value={listLabel} />
          {word.level !== undefined && <Field label={t('word.level')} value={word.level} />}
          <Field label={t('word.pos')} value={posNames.join(' · ')} />
          <Field label={t('word.note')} value={word.note ?? '—'} lang="en" />
          {word.sense !== undefined && (
            <Field label={t('word.sense')} value={word.sense} lang="en" />
          )}
          {word.reviewNote !== undefined && (
            <Field label={t('word.reviewNote')} value={word.reviewNote} lang="en" />
          )}
          {word.flags.length > 0 && <Field label={t('word.flags')} value={word.flags.join(', ')} />}
          <Field label={t('word.id')} value={word.id} />
        </dl>
      </div>
    </Modal>
  )
}
