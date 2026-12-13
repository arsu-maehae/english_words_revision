import type { ResetScope, SyncKind } from '../../types/sync.ts'

/** The kinds of record each reset erases. Settings are reset by writing them. */
export const RESET_SCOPES: Record<ResetScope, readonly SyncKind[]> = {
  progress: ['card', 'reviewLog'],
  everything: ['card', 'reviewLog', 'customDeck', 'wordEdit', 'ignoredWord'],
}

export const isResetScope = (key: string): key is ResetScope =>
  key === 'progress' || key === 'everything'

/** The reset scopes that erase records of `kind`. */
export function scopesCovering(kind: SyncKind): ResetScope[] {
  return (Object.keys(RESET_SCOPES) as ResetScope[]).filter((scope) =>
    RESET_SCOPES[scope].includes(kind),
  )
}
