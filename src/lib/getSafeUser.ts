import { supabase } from './supabase'

export async function getSafeUser() {
  try {
    // 1. Read persisted session from localStorage first (never hits network)
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (session?.user) {
      return { user: session.user, isOffline: typeof navigator !== 'undefined' ? !navigator.onLine : false }
    }

    // 2. If no cached session and browser is offline, return null cleanly without throwing
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { user: null, isOffline: true }
    }

    // 3. Otherwise verify live user from Supabase
    const {
      data: { user },
    } = await supabase.auth.getUser()

    return { user, isOffline: false }
  } catch {
    return { user: null, isOffline: true }
  }
}