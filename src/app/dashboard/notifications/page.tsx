'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { getSafeUser } from '@/lib/getSafeUser'
import {
  Bell,
  CheckCircle2,
  Clock,
  XCircle,
  FileText,
  Megaphone,
  WifiOff,
  RefreshCw,
} from 'lucide-react'

interface NotificationItem {
  id: string
  title: string
  message: string
  type: 'approved' | 'released' | 'rejected' | 'pending' | 'announcement'
  date: string
  href: string
}

export default function NotificationsPage() {
  const [loading, setLoading] = useState(true)
  const [isOffline, setIsOffline] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])

  const fetchNotifications = useCallback(async () => {
    const { user, isOffline: offlineNow } = await getSafeUser()
    setIsOffline(offlineNow)

    if (!user) {
      setLoading(false)
      return
    }

    const cacheKey = `lamion_notifications_cache_${user.id}`

    // 1. Hydrate cached notifications immediately for instant/offline display
    try {
      const cached = localStorage.getItem(cacheKey)
      if (cached) {
        setNotifications(JSON.parse(cached))
      }
    } catch {
      // Ignore corrupt cache
    }

    if (offlineNow) {
      setLoading(false)
      return
    }

    // 2. Fetch fresh requests & announcements when online
    try {
      const [{ data: requests }, { data: announcements }] = await Promise.all([
        supabase
          .from('document_requests')
          .select('*')
          .eq('user_id', user.id)
          .order('date_requested', { ascending: false })
          .limit(15),
        supabase
          .from('announcements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(5),
      ])

      const items: NotificationItem[] = []

      if (requests) {
        for (const req of requests) {
          const status = (req.status || 'Pending').toLowerCase()
          let type: NotificationItem['type'] = 'pending'
          let title = `${req.document_type} — ${req.status || 'Pending'}`
          let message = `Reference ${req.reference_number || req.id.slice(0, 8).toUpperCase()} is currently ${req.status || 'Pending'}.`

          if (status === 'approved' || status === 'ready for pickup') {
            type = 'approved'
            title = `${req.document_type} is Ready!`
            message = `Your request (${req.reference_number || 'N/A'}) has been approved and is ready at the Barangay Hall.`
          } else if (status === 'released') {
            type = 'released'
            title = `${req.document_type} Released`
            message = `Your document (${req.reference_number || 'N/A'}) has been marked as released.`
          } else if (status === 'rejected') {
            type = 'rejected'
            title = `${req.document_type} Rejected`
            message = req.rejection_reason
              ? `Reason: ${req.rejection_reason}`
              : `Your request (${req.reference_number || 'N/A'}) was declined. Please check details or contact barangay staff.`
          }

          items.push({
            id: `req-${req.id}`,
            title,
            message,
            type,
            date: req.date_requested || new Date().toISOString(),
            href: '/dashboard/requests',
          })
        }
      }

      if (announcements) {
        for (const ann of announcements) {
          items.push({
            id: `ann-${ann.id}`,
            title: `Barangay Advisory: ${ann.title}`,
            message: ann.content ? ann.content.slice(0, 120) : 'New announcement posted.',
            type: 'announcement',
            date: ann.created_at || new Date().toISOString(),
            href: '/dashboard/announcements',
          })
        }
      }

      items.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

      setNotifications(items)
      localStorage.setItem(cacheKey, JSON.stringify(items))
    } catch {
      setIsOffline(true)
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    fetchNotifications()

    const handleOnline = () => {
      setIsOffline(false)
      fetchNotifications()
    }
    const handleOffline = () => setIsOffline(true)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [fetchNotifications])

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading notifications...</div>
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-20">
      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Offline Mode:</strong> Showing saved notifications. Reconnect to check for
              new updates.
            </span>
          </div>
          <button
            type="button"
            onClick={() => fetchNotifications()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#0A3A2A] flex items-center gap-2">
            <Bell className="w-6 h-6" /> Notifications
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Updates on your document requests and Barangay Lamion advisories.
          </p>
        </div>
      </div>

      {/* Notifications List */}
      {notifications.length === 0 ? (
        <div className="bg-white p-10 rounded-2xl border border-gray-200 text-center space-y-2">
          <Bell className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-base font-bold text-gray-900">No notifications yet</p>
          <p className="text-xs text-gray-500">
            Status updates for your document requests and barangay announcements will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => {
            const Icon =
              item.type === 'approved' || item.type === 'released'
                ? CheckCircle2
                : item.type === 'rejected'
                ? XCircle
                : item.type === 'announcement'
                ? Megaphone
                : Clock

            const iconStyle =
              item.type === 'approved' || item.type === 'released'
                ? 'bg-green-100 text-green-700'
                : item.type === 'rejected'
                ? 'bg-red-100 text-red-700'
                : item.type === 'announcement'
                ? 'bg-[#E8F5F1] text-[#0A3A2A]'
                : 'bg-yellow-100 text-yellow-700'

            return (
              <Link
                key={item.id}
                href={item.href}
                className="block bg-white p-4 rounded-2xl border border-gray-200 shadow-xs hover:border-[#0A3A2A]/30 hover:bg-gray-50/70 transition"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${iconStyle}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-gray-900">{item.title}</p>
                      <span className="text-[11px] text-gray-400">
                        {new Date(item.date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1 leading-relaxed">{item.message}</p>
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}