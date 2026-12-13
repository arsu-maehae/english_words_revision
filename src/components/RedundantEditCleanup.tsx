import { useEffect } from 'react'
import { wordEditRepo } from '../db/index.ts'
import { loadTranslations, onTranslationsLoaded } from '../lib/translations/loadTranslations.ts'

/**
 * Each time the translations are loaded (at app start, or again after a failed
 * load), delete word edits that no longer change anything. Renders nothing.
 * Must be inside an open database.
 */
export default function RedundantEditCleanup() {
  useEffect(() => {
    const stop = onTranslationsLoaded((translations) => {
      // Housekeeping nobody asked for: if it fails, the next start tries again.
      wordEditRepo.removeRedundant(translations.getTranslation).catch(() => undefined)
    })
    // A failed load is shown (and retried) by the pages that need the data.
    loadTranslations().catch(() => undefined)
    return stop
  }, [])
  return null
}
