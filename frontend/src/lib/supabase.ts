import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !publishableKey) {
  throw new Error('VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY is missing. Copy frontend/.env.example to frontend/.env.')
}

/** Browser client for login. It uses the publishable key only; the secret key never leaves the backend. */
export const supabase = createClient(url, publishableKey)
