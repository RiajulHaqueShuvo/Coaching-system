import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * The connection to EduPilot's cloud database, or null when this build has no Supabase project
 * configured (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY). Without one the app runs as before:
 * one center, saved in this browser, no sign-in.
 *
 * The anon key is public by design: the database's row-level security decides what each
 * signed-in person may see. The service_role key must never be put here.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && anonKey
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // Email links (confirm, reset password) come back with a one-time code in the URL.
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null

export const cloudEnabled = supabase !== null

/** The configured client; only call where cloud mode is already established. */
export function cloud(): SupabaseClient {
  if (!supabase) throw new Error('EduPilot cloud is not configured')
  return supabase
}
