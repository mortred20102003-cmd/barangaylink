'use client'

import { create } from 'zustand'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/types'

const ADMIN_ROLES = [
  'super_admin',
  'admin',
  'captain',
  'secretary',
  'treasurer',
  'kagawad',
  'staff',
]

interface AuthState {
  user: User | null
  profile: Profile | null
  role: string
  isAdmin: boolean
  isVerified: boolean
  loading: boolean
  initialized: boolean
  initializeAuth: () => Promise<void>
  refreshProfile: () => Promise<void>
  signOut: () => Promise<void>
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  profile: null,
  role: 'resident',
  isAdmin: false,
  isVerified: false,
  loading: true,
  initialized: false,

  initializeAuth: async () => {
    if (get().initialized) return
    set({ initialized: true, loading: true })

    const loadUserAndProfile = async (currentUser: User | null) => {
      if (!currentUser) {
        if (typeof window !== 'undefined') localStorage.removeItem('userRole')
        set({
          user: null,
          profile: null,
          role: 'resident',
          isAdmin: false,
          isVerified: false,
          loading: false,
        })
        return
      }

      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle()

      const resolvedRole =
        currentUser.email === 'mchaeldeleon@gmail.com'
          ? 'super_admin'
          : profileData?.role || 'resident'

      if (typeof window !== 'undefined') {
        localStorage.setItem('userRole', resolvedRole)
      }

      set({
        user: currentUser,
        profile: (profileData as Profile) || null,
        role: resolvedRole,
        isAdmin: ADMIN_ROLES.includes(resolvedRole.toLowerCase()),
        isVerified: profileData?.verification_status === 'Verified',
        loading: false,
      })
    }

    const {
      data: { user },
    } = await supabase.auth.getUser()
    await loadUserAndProfile(user)

    supabase.auth.onAuthStateChange((_event, session) => {
      // Defer DB queries outside the synchronous auth callback to avoid Supabase auth lock deadlocks
      setTimeout(() => {
        loadUserAndProfile(session?.user ?? null)
      }, 0)
    })
  },

  refreshProfile: async () => {
    const currentUser = get().user
    if (!currentUser) return

    const { data: profileData } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', currentUser.id)
      .maybeSingle()

    if (profileData) {
      const resolvedRole =
        currentUser.email === 'mchaeldeleon@gmail.com'
          ? 'super_admin'
          : profileData.role || 'resident'

      set({
        profile: profileData as Profile,
        role: resolvedRole,
        isAdmin: ADMIN_ROLES.includes(resolvedRole.toLowerCase()),
        isVerified: profileData.verification_status === 'Verified',
      })
    }
  },

  signOut: async () => {
    await supabase.auth.signOut()
    if (typeof window !== 'undefined') {
      localStorage.removeItem('userRole')
    }
    set({
      user: null,
      profile: null,
      role: 'resident',
      isAdmin: false,
      isVerified: false,
      loading: false,
    })
  },
}))