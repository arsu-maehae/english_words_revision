import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { wordEditRepo } from '../../db/index.ts'
import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { accountAvailable } from '../../lib/auth/account.ts'
import { buildDisplayMap } from '../../lib/translations/displayEntry.ts'
import { useTranslations } from '../../lib/translations/useTranslations.ts'
import { useVocab } from '../../lib/vocab/useVocab.ts'
import { Figure, Section } from '../stats/Section.tsx'

const REPO_URL = 'https://github.com/arsu-maehae/english_words_revision'

export default function AboutSection() {
  const t = useT()
  const language = useUiLanguage()
  const vocab = useVocab()
  const translations = useTranslations()
  const edits = useLiveQuery(() => wordEditRepo.getAll(), [])

  const counts = useMemo(() => {
    if (vocab.status !== 'ready' || translations.status !== 'ready' || !edits) return undefined
    const shown = buildDisplayMap(vocab.data.entries, {
      translations: translations.data,
      edits: new Map(edits.map((edit) => [edit.wordId, edit])),
    })
    return {
      translated: shown.size,
      verified: [...shown.values()].filter((entry) => entry.verified).length,
      total: vocab.data.entries.length,
    }
  }, [vocab, translations, edits])

  // The deployed site includes the published IELTS pack (docs/local-packs.md),
  // whose licence differs from the code's, so its notice shows whenever it is loaded.
  const hasPack = (id: string) =>
    vocab.status === 'ready' && vocab.data.packs.some((pack) => pack.id === id)
  const hasIelts = hasPack('ielts')
  // The owner's own list: no third-party credit, but its Thai and examples are AI-written.
  const hasReading = hasPack('ielts-reading')
  // The owner's own word list of idioms: no third-party credit, AI-written and unverified.
  const hasIdioms = hasPack('idioms')

  return (
    <Section title={t('settings.about')}>
      <p className="text-sm">{t('settings.translationNote')}</p>
      <dl className="grid grid-cols-3 gap-3">
        {(['translated', 'verified', 'total'] as const).map((key) => (
          <Figure
            key={key}
            label={t(`settings.about.${key}`)}
            value={counts ? formatNumber(counts[key], language) : '—'}
          />
        ))}
      </dl>
      {accountAvailable() && <p className="text-sm">{t('settings.about.privacy')}</p>}
      <p className="text-sm text-slate-600 dark:text-slate-400">{t('settings.about.credit')}</p>
      {hasIelts && (
        <div className="space-y-2 text-sm text-slate-600 dark:text-slate-400">
          <p>{t('settings.about.creditIelts')}</p>
          <p>{t('settings.about.ieltsExamples')}</p>
        </div>
      )}
      {hasReading && (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t('settings.about.creditReading')}
        </p>
      )}
      {hasIdioms && (
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t('settings.about.creditIdioms')}
        </p>
      )}
      <p className="text-sm">
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-indigo-700 underline dark:text-indigo-300"
        >
          {t('settings.about.source')}
        </a>
      </p>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        {t('settings.about.version', { version: __APP_VERSION__ })}
      </p>
    </Section>
  )
}
