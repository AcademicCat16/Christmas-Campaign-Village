/** Build-time configuration. DEMO unless VITE_APP_MODE=live AND Supabase settings are present. */
const env = (import.meta.env ?? {}) as Record<string, unknown> // {} under plain Node (unit tests)
export const SUPABASE_URL = (env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
export const SUPABASE_ANON_KEY = (env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || ''
export const MODE: 'demo' | 'live' = env.VITE_APP_MODE === 'live' && SUPABASE_URL && SUPABASE_ANON_KEY ? 'live' : 'demo'
export const IS_DEMO = MODE === 'demo'
