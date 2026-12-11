import type { UiLanguage } from '../../types/settings.ts'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const MONTH = 30 * DAY
const YEAR = 365 * DAY

const UNITS = {
  en: {
    lessThanMinute: '<1m',
    minute: (n: string) => `${n}m`,
    hour: (n: string) => `${n}h`,
    day: (n: string) => `${n}d`,
    month: (n: string) => `${n}mo`,
    year: (n: string) => `${n}y`,
  },
  th: {
    lessThanMinute: '<1 นาที',
    minute: (n: string) => `${n} นาที`,
    hour: (n: string) => `${n} ชม.`,
    day: (n: string) => `${n} วัน`,
    month: (n: string) => `${n} เดือน`,
    year: (n: string) => `${n} ปี`,
  },
} satisfies Record<UiLanguage, unknown>

/** One decimal place, with a trailing ".0" dropped: 1.2 -> "1.2", 3 -> "3". */
const oneDecimal = (n: number) => String(Math.round(n * 10) / 10)

/**
 * A short label for a span of time, as on Anki's answer buttons:
 * "<1m", "10m", "1.5h", "1d", "3mo", "1.2y" (English) or the Thai equivalents
 * ("10 นาที", "1 วัน", "3 เดือน", "1.2 ปี").
 *
 * Units: minutes below an hour, hours below a day, days below a month (30
 * days), months below a year (365 days), then years. Rounding that reaches the
 * next unit moves up to it, so 59.7 minutes reads "1h", never "60m".
 * Negative spans count as zero.
 */
export function formatInterval(ms: number, language: UiLanguage): string {
  const text = UNITS[language]
  const span = Math.max(0, ms)

  if (span < MINUTE) return text.lessThanMinute
  const minutes = Math.round(span / MINUTE)
  if (minutes < 60) return text.minute(String(minutes))
  const hours = Math.round((span / HOUR) * 10) / 10
  if (hours < 24) return text.hour(oneDecimal(hours))
  const days = Math.round(span / DAY)
  if (days < 30) return text.day(String(days))
  const months = Math.round((span / MONTH) * 10) / 10
  if (months < 12) return text.month(oneDecimal(months))
  return text.year(oneDecimal(span / YEAR))
}
