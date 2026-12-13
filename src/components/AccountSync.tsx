/**
 * Starts sync when the app opens on a signed-in device. Anyone else, and every
 * build without Supabase settings, loads nothing for it.
 */
import { useEffect } from 'react'
import { isSignedIn } from '../db/syncStateRepo.ts'
import { accountAvailable, loadAccount } from '../lib/auth/account.ts'

export default function AccountSync() {
  useEffect(() => {
    if (!accountAvailable()) return
    isSignedIn()
      .then(async (signedIn) => {
        if (signedIn) await loadAccount()
      })
      // Studying never depends on it. Settings shows the state when opened.
      .catch(() => undefined)
  }, [])
  return null
}
