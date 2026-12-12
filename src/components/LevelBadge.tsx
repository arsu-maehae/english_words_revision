import { useT } from '../i18n/index.ts'
import type { Level } from '../types/vocab.ts'

/** The CEFR level of a word, e.g. "A1". */
export default function LevelBadge({ level }: { level: Level }) {
  const t = useT()
  return (
    <span
      aria-label={t('review.level', { level })}
      className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200"
    >
      {level}
    </span>
  )
}
