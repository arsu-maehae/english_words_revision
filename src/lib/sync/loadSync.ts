/**
 * The only way the app reaches Supabase: a dynamic import, so the library is in
 * a file of its own that only a configured build ever asks for.
 */
import type * as Auth from '../auth/supabaseAuth.ts'
import { syncConfig, type SyncConfig } from './config.ts'
import type * as Supabase from './supabaseBackend.ts'

export type LoadedSync = { config: SyncConfig } & typeof Supabase & typeof Auth

/** Null, without loading anything, when the build has no Supabase settings. */
export function loadSync(config = syncConfig()): Promise<LoadedSync> | null {
  if (config === null) return null
  return Promise.all([import('./supabaseBackend.ts'), import('../auth/supabaseAuth.ts')]).then(
    ([supabase, auth]) => ({ ...supabase, ...auth, config }),
  )
}
