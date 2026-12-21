import { useT } from '../i18n/index.ts'

/** The other variants of a template headword, in small print. */
export default function AlsoForms({ forms }: { forms: readonly string[] | undefined }) {
  const t = useT()
  if (forms === undefined || forms.length === 0) return null
  return (
    <p className="text-sm break-words text-slate-500 dark:text-slate-400">
      {t('word.also')}: <span lang="en">{forms.join('; ')}</span>
    </p>
  )
}
