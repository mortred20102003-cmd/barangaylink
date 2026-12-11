import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

// Offline-safe fetch wrapper so Supabase never triggers Next.js "Failed to fetch" overlay offline
const offlineSafeFetch: typeof fetch = async (input, init) => {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return new Response(
      JSON.stringify({ message: 'Offline mode active', code: 'OFFLINE' }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }

  try {
    return await fetch(input, init)
  } catch {
    return new Response(
      JSON.stringify({ message: 'Network unreachable', code: 'NETWORK_ERROR' }),
      {
        status: 503,
        statusText: 'Service Unavailable',
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
  global: {
    fetch: offlineSafeFetch,
  },
})