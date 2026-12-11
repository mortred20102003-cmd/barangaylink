'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  FileEdit,
  LayoutDashboard,
  FileText,
  Bell,
  LogOut,
  ShieldCheck,
  Users,
  UserCog,
  ShieldAlert,
  Megaphone,
  MessageSquare,
  Wallet,
  WifiOff,
  Home,
  BarChart3,
  History,
} from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useState, useEffect } from 'react'

const STAFF_ROLES = ['super_admin', 'admin', 'captain', 'secretary', 'staff', 'treasurer']

export default function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()
  const [role, setRole] = useState<string>('resident')
  const [email, setEmail] = useState<string>('')
  const [loading, setLoading] = useState(true)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    setIsOffline(typeof navigator !== 'undefined' ? !navigator.onLine : false)

    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const checkUser = async () => {
      // 1. Read persisted session from localStorage first (works even offline)
      const {
        data: { session },
      } = await supabase.auth.getSession()

      let activeUser = session?.user || null

      // 2. If online, verify live user session as well
      if (!activeUser && (typeof navigator === 'undefined' || navigator.onLine)) {
        const {
          data: { user },
        } = await supabase.auth.getUser()
        activeUser = user
      }

      if (activeUser) {
        const userEmail = activeUser.email || localStorage.getItem('userEmail') || ''
        setEmail(userEmail)
        if (userEmail) localStorage.setItem('userEmail', userEmail)

        // Restore cached role & avatar immediately for instant/offline render
        const storedRole =
          localStorage.getItem('userRole') || localStorage.getItem('user_role')
        if (storedRole) {
          setRole(storedRole.toLowerCase().trim())
        }

        const cachedAvatar = localStorage.getItem(`avatar_${activeUser.id}`)
        if (cachedAvatar) {
          setAvatarUrl(cachedAvatar)
        }

        if (userEmail.toLowerCase() === 'mchaeldeleon@gmail.com') {
          setRole('super_admin')
          localStorage.setItem('userRole', 'super_admin')
          localStorage.setItem('user_role', 'super_admin')
        }

        // 3. Refresh from Supabase if online
        if (typeof navigator === 'undefined' || navigator.onLine) {
          const { data } = await supabase
            .from('profiles')
            .select('role, avatar_url')
            .eq('id', activeUser.id)
            .maybeSingle()

          if (data?.avatar_url !== undefined) {
            setAvatarUrl(data.avatar_url || null)
            if (data.avatar_url) {
              localStorage.setItem(`avatar_${activeUser.id}`, data.avatar_url)
            } else {
              localStorage.removeItem(`avatar_${activeUser.id}`)
            }
          }

          if (data?.role && userEmail.toLowerCase() !== 'mchaeldeleon@gmail.com') {
            const normalized = data.role.toLowerCase().trim()
            setRole(normalized)
            localStorage.setItem('userRole', normalized)
            localStorage.setItem('user_role', normalized)
          }
        }
      }

      setLoading(false)
    }
    checkUser()
  }, [])

  // Listen for live avatar uploads/removals from Profile pages
  useEffect(() => {
    const handleAvatarUpdate = (e: Event) => {
      const customEvent = e as CustomEvent<string | null>
      setAvatarUrl(customEvent.detail)
    }
    window.addEventListener('avatar-updated', handleAvatarUpdate)
    return () => window.removeEventListener('avatar-updated', handleAvatarUpdate)
  }, [])

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut()
    } catch {
      // Allow local logout even if offline
    }
    localStorage.removeItem('userRole')
    localStorage.removeItem('user_role')
    localStorage.removeItem('userEmail')
    router.push('/login')
  }

  const normalizedRole = role.toLowerCase().trim()
  const isStaff = STAFF_ROLES.includes(normalizedRole)

  const displayRole =
    normalizedRole === 'super_admin' || normalizedRole === 'captain'
      ? 'Barangay Captain'
      : normalizedRole === 'treasurer'
      ? 'Barangay Treasurer'
      : normalizedRole === 'secretary'
      ? 'Barangay Secretary'
      : normalizedRole === 'staff' || normalizedRole === 'admin'
      ? 'Barangay Staff'
      : 'Resident'

  const navItems = isStaff
    ? [
        {
          name: 'Dashboard',
          href: normalizedRole === 'treasurer' ? '/dashboard/admin/payments' : '/dashboard/admin',
          icon: LayoutDashboard,
        },
      ]
    : [
        { name: 'Households', href: '/dashboard/admin/households', icon: Home },
        { name: 'Reports', href: '/dashboard/admin/reports', icon: BarChart3 },
        { name: 'Audit Trail', href: '/dashboard/admin/audit-trail', icon: History },
        { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
        { name: 'My Requests', href: '/dashboard/requests', icon: FileText },
        { name: 'Announcements', href: '/dashboard/announcements', icon: Megaphone },
        { name: 'Messages', href: '/dashboard/messages', icon: MessageSquare },
        { name: 'Notifications', href: '/dashboard/notifications', icon: Bell },
      ]

  const adminItems = [
    {
      name: 'Residents',
      href: '/dashboard/residents',
      icon: Users,
      roles: ['super_admin', 'captain', 'secretary'],
    },
    {
      name: 'Households',
      href: '/dashboard/admin/households',
      icon: Home,
      roles: ['super_admin', 'captain', 'secretary'],
    },
    {
      name: 'Processing',
      href: '/dashboard/admin/processing',
      icon: ShieldCheck,
      roles: ['super_admin', 'captain', 'secretary', 'staff'],
    },
    {
      name: 'Payments',
      href: '/dashboard/admin/payments',
      icon: Wallet,
      roles: ['treasurer', 'captain', 'super_admin', 'secretary'],
    },
    {
      name: 'Verifications',
      href: '/dashboard/admin/verifications',
      icon: ShieldAlert,
      roles: ['super_admin', 'captain', 'secretary'],
    },
    {
      name: 'Corrections',
      href: '/dashboard/admin/corrections',
      icon: FileEdit,
      roles: ['super_admin', 'captain', 'secretary'],
    },
    {
      name: 'Announcements',
      href: '/dashboard/admin/announcements',
      icon: Megaphone,
      roles: ['super_admin', 'captain', 'secretary', 'staff', 'treasurer'],
    },
    {
      name: 'Messages',
      href: '/dashboard/messages',
      icon: MessageSquare,
      roles: ['super_admin', 'captain', 'secretary'],
    },
    {
      name: 'Reports',
      href: '/dashboard/admin/reports',
      icon: BarChart3,
      roles: ['super_admin', 'captain', 'secretary', 'treasurer'],
    },
    {
      name: 'Audit Trail',
      href: '/dashboard/admin/audit-trail',
      icon: History,
      roles: ['super_admin', 'captain'],
    },
    {
      name: 'User Roles',
      href: '/dashboard/admin/users',
      icon: UserCog,
      roles: ['super_admin', 'captain'],
    },
  ].filter((item) => item.roles.includes(normalizedRole))

  const profileLink = isStaff ? '/dashboard/admin/profile' : '/dashboard/profile'

  if (loading) return <aside className="w-64 bg-[#0A3A2A] text-white min-h-screen"></aside>

  return (
    <aside className="w-64 bg-[#0A3A2A] text-white min-h-screen flex flex-col">
      {/* Logo Area */}
      <div className="p-6 pb-4 flex items-center gap-3">
        <div className="w-11 h-11 rounded-full bg-white p-1 flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
          <img
            src="/bongao-logo.png"
            alt="Municipality of Bongao Seal"
            className="w-full h-full object-contain"
          />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-wide leading-tight">LamionLink</h1>
          <p className="text-[11px] text-emerald-200/90 font-medium">Bongao, Tawi-Tawi</p>
        </div>
      </div>

      {/* Offline Status Pill */}
      {isOffline && (
        <div className="mx-4 mb-3 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-semibold flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0" />
          <span>Offline Mode (Cached)</span>
        </div>
      )}

      {/* Top Profile Card */}
      <div className="px-4 pb-3">
        <Link
          href={profileLink}
          className={`flex items-center gap-3 px-3.5 py-3 rounded-xl border border-white/10 transition-colors ${
            pathname === profileLink
              ? 'bg-[#155A43] ring-1 ring-emerald-300/40'
              : 'bg-white/5 hover:bg-[#155A43]'
          }`}
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt="Profile"
              className="h-9 w-9 rounded-full object-cover shrink-0 border border-white/20 shadow-xs"
            />
          ) : (
            <div className="h-9 w-9 rounded-full bg-orange-500 flex items-center justify-center text-white font-bold shrink-0 shadow-xs">
              {email.charAt(0).toUpperCase() || 'N'}
            </div>
          )}
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-semibold text-white truncate">
              {email || 'Loading...'}
            </span>
            <span className="text-[11px] text-orange-300 font-bold">{displayRole}</span>
          </div>
        </Link>
      </div>

      <nav className="flex-1 mt-1 px-4 space-y-2 overflow-y-auto">
        {navItems.map((item) => {
          const isActive = pathname === item.href
          return (
            <Link
              key={item.name}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                isActive
                  ? 'bg-white text-[#0A3A2A] font-semibold'
                  : 'text-gray-200 hover:bg-[#155A43]'
              }`}
            >
              <item.icon className="w-5 h-5" />
              {item.name}
            </Link>
          )
        })}

        {isStaff && (
          <>
            <div className="pt-4 pb-2">
              <p className="px-4 text-xs font-bold text-gray-400 uppercase tracking-wider">
                Admin Tools
              </p>
            </div>
            {adminItems.map((item) => {
              const isActive = pathname === item.href
              return (
                <Link
                  key={item.name}
                  href={item.href}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    isActive
                      ? 'bg-white text-[#0A3A2A] font-semibold'
                      : 'text-gray-200 hover:bg-[#155A43]'
                  }`}
                >
                  <item.icon className="w-5 h-5" />
                  {item.name}
                </Link>
              )
            })}
          </>
        )}
      </nav>

      {/* Bottom Section: Sign Out */}
      <div className="border-t border-[#155A43]">
        <button
          onClick={handleLogout}
          className="flex items-center gap-3 px-4 py-3.5 w-full text-left text-gray-200 hover:bg-[#155A43] transition-colors"
        >
          <LogOut className="w-5 h-5" />
          <span className="text-sm font-medium">Sign Out</span>
        </button>
      </div>
    </aside>
  )
}