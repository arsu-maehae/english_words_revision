import { exportBackup } from '../../db/backupRepo.ts'
import { backupFileName } from '../../lib/backup/format.ts'
import { downloadJson } from '../../lib/download.ts'

/** Save all the user's data as a file. */
export async function downloadBackup(): Promise<void> {
  const now = Date.now()
  downloadJson(backupFileName(now), await exportBackup(now))
}
