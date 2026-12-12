const DAY_MS = 86_400_000

/** Don't nag before there is something worth keeping. */
export const REMIND_FROM_REVIEWS = 50
export const BACKUP_GOOD_FOR_DAYS = 14
export const DISMISSED_FOR_DAYS = 7

export interface ReminderInput {
  /** Reviews in the history. */
  reviews: number
  lastBackupAt: number | undefined
  dismissedAt: number | undefined
  now: number
}

/** Whether Home should suggest a backup. */
export function shouldRemindBackup({
  reviews,
  lastBackupAt,
  dismissedAt,
  now,
}: ReminderInput): boolean {
  if (reviews < REMIND_FROM_REVIEWS) return false
  if (lastBackupAt !== undefined && now - lastBackupAt <= BACKUP_GOOD_FOR_DAYS * DAY_MS) {
    return false
  }
  return dismissedAt === undefined || now - dismissedAt >= DISMISSED_FOR_DAYS * DAY_MS
}
