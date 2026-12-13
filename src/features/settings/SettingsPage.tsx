import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useId, useState } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
import { reportWriteError } from '../../components/writeError.ts'
import { settingsRepo } from '../../db/index.ts'
import { useT } from '../../i18n/index.ts'
import {
  chosenDirections,
  directionChoice,
  DIRECTION_CHOICES,
  MAX_REVIEWS_RANGE,
  NEW_CARDS_RANGE,
  RETENTION_RANGE,
} from '../../lib/settings/validation.ts'
import type { Settings, Theme, UiLanguage } from '../../types/settings.ts'
import AccountSection from '../account/AccountSection.tsx'
import { Note, Section } from '../stats/Section.tsx'
import AboutSection from './AboutSection.tsx'
import BackupSection from './BackupSection.tsx'
import ChoiceGroup from './ChoiceGroup.tsx'
import DangerZone from './DangerZone.tsx'
import NumberSetting from './NumberSetting.tsx'

const THEMES: readonly Theme[] = ['system', 'light', 'dark']
/** Each language is named in itself. */
const LANGUAGES: readonly { value: UiLanguage; label: string; lang: UiLanguage }[] = [
  { value: 'en', label: 'English', lang: 'en' },
  { value: 'th', label: 'ไทย', lang: 'th' },
]
const SAVED_FOR_MS = 2000

type Part = 'study' | 'appearance'

/**
 * The "Saved" confirmation beside a section's heading. It takes its own place
 * in the line, so it never covers a control, and is always there for screen
 * readers to hear it being filled.
 */
function SavedNote({ show }: { show: boolean }) {
  const t = useT()
  return (
    <span
      role="status"
      aria-live="polite"
      className="text-sm font-medium text-green-700 dark:text-green-400"
    >
      {show && t('settings.saved')}
    </span>
  )
}

function RetentionSetting({
  value,
  onSave,
}: {
  value: number
  onSave: (retention: number) => void
}) {
  const t = useT()
  const id = useId()
  const saved = Math.round(value * 100)
  /** Keeps the thumb where it was put while the save is on its way. */
  const [draft, setDraft] = useState<number>()
  const [seen, setSeen] = useState(saved)
  if (seen !== saved) {
    setSeen(saved)
    setDraft(undefined)
  }
  const percent = draft ?? saved

  return (
    <div className="space-y-1">
      <div className="flex justify-between gap-3 text-sm font-medium">
        <label htmlFor={id}>{t('settings.retention')}</label>
        <span aria-hidden="true" className="tabular-nums">
          {percent}%
        </span>
      </div>
      <input
        id={id}
        type="range"
        min={RETENTION_RANGE.min}
        max={RETENTION_RANGE.max}
        step={1}
        value={percent}
        aria-valuetext={`${String(percent)}%`}
        aria-describedby={`${id}-note`}
        onChange={(event) => {
          const next = Number(event.target.value)
          setDraft(next)
          onSave(next / 100)
        }}
        className="h-11 w-full accent-indigo-600"
      />
      <p id={`${id}-note`} className="text-xs text-slate-500 dark:text-slate-400">
        {t('settings.retention.note')}
      </p>
    </div>
  )
}

export default function SettingsPage() {
  const t = useT()
  const settings = useLiveQuery(() => settingsRepo.get(), [])
  /** The last save: where, and a count so that each one shows afresh. */
  const [saved, setSaved] = useState<{ part: Part; n: number }>()

  useEffect(() => {
    if (saved === undefined) return undefined
    const timer = setTimeout(() => {
      setSaved(undefined)
    }, SAVED_FOR_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [saved])

  const save = (part: Part, patch: Partial<Settings>) => {
    settingsRepo
      .update(patch)
      .then(() => {
        setSaved((last) => ({ part, n: (last?.n ?? 0) + 1 }))
      })
      .catch(reportWriteError)
  }

  if (!settings) return <StatusMessage title={t('common.loading')} />

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('settings.title')}</h1>

      <Section title={t('settings.study')} aside={<SavedNote show={saved?.part === 'study'} />}>
        <NumberSetting
          label={t('settings.newCards')}
          value={settings.newCardsPerDay}
          range={NEW_CARDS_RANGE}
          onSave={(newCardsPerDay) => {
            save('study', { newCardsPerDay })
          }}
        />
        <NumberSetting
          label={t('settings.maxReviews')}
          value={settings.maxReviewsPerDay}
          range={MAX_REVIEWS_RANGE}
          onSave={(maxReviewsPerDay) => {
            save('study', { maxReviewsPerDay })
          }}
        />
        <RetentionSetting
          value={settings.desiredRetention}
          onSave={(desiredRetention) => {
            save('study', { desiredRetention })
          }}
        />
        <ChoiceGroup
          legend={t('settings.directions')}
          value={directionChoice(settings.directions)}
          options={DIRECTION_CHOICES.map((value) => ({
            value,
            label: t(`settings.directions.${value}`),
          }))}
          onChange={(choice) => {
            save('study', { directions: chosenDirections(choice) })
          }}
        />
        <Note>{t('settings.directions.note')}</Note>
      </Section>

      <Section
        title={t('settings.appearance')}
        aside={<SavedNote show={saved?.part === 'appearance'} />}
      >
        <ChoiceGroup
          legend={t('settings.language')}
          value={settings.uiLanguage}
          options={LANGUAGES}
          onChange={(uiLanguage) => {
            save('appearance', { uiLanguage })
          }}
        />
        <ChoiceGroup
          legend={t('settings.theme')}
          value={settings.theme}
          options={THEMES.map((value) => ({ value, label: t(`settings.theme.${value}`) }))}
          onChange={(theme) => {
            save('appearance', { theme })
          }}
        />
      </Section>

      <AccountSection />
      <BackupSection lastBackupAt={settings.lastBackupAt} />
      <AboutSection />
      <DangerZone />
    </div>
  )
}
