import type { ReactNode } from 'react'
import { CheckIcon, ClockIcon, EyeOffIcon, PencilIcon } from '../../components/icons.tsx'
import { useT, type TranslationKey } from '../../i18n/index.ts'

interface StatusIconsProps {
  verified: boolean
  edited: boolean
  awaiting: boolean
  ignored: boolean
}

function Status({ label, color, icon }: { label: TranslationKey; color: string; icon: ReactNode }) {
  const t = useT()
  return (
    <span title={t(label)} className={color}>
      {icon}
      <span className="sr-only">{t(label)}</span>
    </span>
  )
}

/** Small icons for what is special about a word, each with a text alternative. */
export default function StatusIcons({ verified, edited, awaiting, ignored }: StatusIconsProps) {
  return (
    <span className="flex items-center gap-1.5">
      {ignored && (
        <Status
          label="status.ignored"
          color="text-slate-500 dark:text-slate-400"
          icon={<EyeOffIcon />}
        />
      )}
      {verified && (
        <Status
          label="status.verified"
          color="text-green-700 dark:text-green-400"
          icon={<CheckIcon />}
        />
      )}
      {edited && (
        <Status
          label="status.edited"
          color="text-indigo-600 dark:text-indigo-400"
          icon={<PencilIcon />}
        />
      )}
      {awaiting && (
        <Status
          label="status.awaiting"
          color="text-amber-600 dark:text-amber-400"
          icon={<ClockIcon />}
        />
      )}
    </span>
  )
}
