import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useId, useState } from 'react'
import StatusMessage from '../../components/StatusMessage.tsx'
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
  /** Counts saves, so that each one shows the confirmation afresh. */
  const [saves, setSaves] = useState(0)
  const [showSaved, setShowSaved] = useState(false)

  useEffect(() => {
    if (saves === 0) return undefined
    const timer = setTimeout(() => {
      setShowSaved(false)
    }, SAVED_FOR_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [saves])

  const save = (patch: Partial<Settings>) => {
    void settingsRepo.update(patch).then(() => {
      setShowSaved(true)
      setSaves((n) => n + 1)
    })
  }

  if (!settings) return <StatusMessage title={t('common.loading')} />

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">{t('settings.title')}</h1>

      <Section title={t('settings.study')}>
        <NumberSetting
          label={t('settings.newCards')}
          value={settings.newCardsPerDay}
          range={NEW_CARDS_RANGE}
          onSave={(newCardsPerDay) => {
            save({ newCardsPerDay })
          }}
        />
        <NumberSetting
          label={t('settings.maxReviews')}
          value={settings.maxReviewsPerDay}
          range={MAX_REVIEWS_RANGE}
          onSave={(maxReviewsPerDay) => {
            save({ maxReviewsPerDay })
          }}
        />
        <RetentionSetting
          value={settings.desiredRetention}
          onSave={(desiredRetention) => {
            save({ desiredRetention })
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
            save({ directions: chosenDirections(choice) })
          }}
        />
        <Note>{t('settings.directions.note')}</Note>
      </Section>

      <Section title={t('settings.appearance')}>
        <ChoiceGroup
          legend={t('settings.language')}
          value={settings.uiLanguage}
          options={LANGUAGES}
          onChange={(uiLanguage) => {
            save({ uiLanguage })
          }}
        />
        <ChoiceGroup
          legend={t('settings.theme')}
          value={settings.theme}
          options={THEMES.map((value) => ({ value, label: t(`settings.theme.${value}`) }))}
          onChange={(theme) => {
            save({ theme })
          }}
        />
      </Section>

      <BackupSection lastBackupAt={settings.lastBackupAt} />
      <AboutSection />
      <DangerZone />

      {/* Always in the page, so that screen readers hear it being filled. */}
      <p
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-30 flex justify-center md:bottom-6"
      >
        {showSaved && (
          <span className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg dark:bg-slate-100 dark:text-slate-900">
            {t('settings.saved')}
          </span>
        )}
      </p>
    </div>
  )
}
