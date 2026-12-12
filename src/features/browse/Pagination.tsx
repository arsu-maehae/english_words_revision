import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'

interface PaginationProps {
  page: number
  pageCount: number
  onPage: (page: number) => void
}

const button =
  'rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-100 disabled:opacity-40 disabled:hover:bg-transparent dark:border-slate-700 dark:hover:bg-slate-800'

export default function Pagination({ page, pageCount, onPage }: PaginationProps) {
  const t = useT()
  const language = useUiLanguage()
  if (pageCount <= 1) return null
  return (
    <nav aria-label={t('browse.pagination')} className="flex items-center justify-between gap-3">
      <button
        type="button"
        className={button}
        disabled={page <= 1}
        onClick={() => {
          onPage(page - 1)
        }}
      >
        {t('browse.prev')}
      </button>
      <span className="text-sm text-slate-600 tabular-nums dark:text-slate-400">
        {t('browse.page', {
          page: formatNumber(page, language),
          pages: formatNumber(pageCount, language),
        })}
      </span>
      <button
        type="button"
        className={button}
        disabled={page >= pageCount}
        onClick={() => {
          onPage(page + 1)
        }}
      >
        {t('browse.next')}
      </button>
    </nav>
  )
}
