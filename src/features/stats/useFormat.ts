import { formatNumber, useT, useUiLanguage } from '../../i18n/index.ts'
import { dayAsUtcDate } from '../../lib/stats/days.ts'

/** Numbers, study days and "N reviews" in the UI language. */
export function useFormat() {
  const t = useT()
  const language = useUiLanguage()
  const locale = language === 'th' ? 'th-TH' : 'en-GB'
  const number = (value: number) => String(formatNumber(value, language))
  return {
    language,
    locale,
    number,
    day: (day: number) =>
      dayAsUtcDate(day).toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
      }),
    reviews: (count: number) =>
      t(count === 1 ? 'stats.count.reviewOne' : 'stats.count.reviews', { count: number(count) }),
  }
}
