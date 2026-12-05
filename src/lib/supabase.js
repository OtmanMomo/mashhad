import { createClient } from '@supabase/supabase-js'

// Public (publishable) values. Access is protected by Row Level Security, not by hiding these.
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL
export const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY
export const BUCKET = 'mashhad'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mashhad-auth' },
})
