/**
 * Whether this build can sync at all. Without both values the app has no
 * account features, makes no requests and never loads the Supabase library.
 */
export interface SyncConfig {
  url: string
  /** The publishable (or legacy anon) key. It is public by design. */
  anonKey: string
}

export function syncConfig(
  env: Pick<ImportMetaEnv, 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'> = import.meta.env,
): SyncConfig | null {
  const url = env.VITE_SUPABASE_URL?.trim()
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim()
  return url && anonKey ? { url, anonKey } : null
}
