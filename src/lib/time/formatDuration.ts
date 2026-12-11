import type { UiLanguage } from '../../types/settings.ts'

const UNITS = {
  en: { h: 'h', m: 'min', s: 's' },
  th: { h: 'ชม.', m: 'นาที', s: 'วินาที' },
} satisfies Record<UiLanguage, Record<'h' | 'm' | 's', string>>

/**
 * A span of time for "time spent": "45 s", "3 min 20 s", "1 h 5 min" (English)
 * or "45 วินาที", "3 นาที 20 วินาที", "1 ชม. 5 นาที". Rounded to the second;
 * zero parts are left out, except that 0 reads "0 s".
 */
export function formatDuration(ms: number, language: UiLanguage): string {
  const total = Math.max(0, Math.round(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const unit = UNITS[language]
  const parts: string[] = []
  if (hours > 0) parts.push(`${String(hours)} ${unit.h}`)
  if (minutes > 0) parts.push(`${String(minutes)} ${unit.m}`)
  // Hours and seconds together are noise: keep seconds only below an hour.
  if (hours === 0 && (seconds > 0 || parts.length === 0)) parts.push(`${String(seconds)} ${unit.s}`)
  return parts.join(' ')
}
