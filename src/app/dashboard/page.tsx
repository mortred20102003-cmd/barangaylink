'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import {
  FileText,
  Clock,
  CheckCircle2,
  MessageSquare,
  Megaphone,
  AlertCircle,
  User,
  Plus,
  Phone,
  Mail,
  MapPin,
  ArrowRight,
  TrendingUp,
  XCircle,
  WifiOff,
  RefreshCw,
} from 'lucide-react'

export default function ResidentDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [isOffline, setIsOffline] = useState(false)
  const [lastSynced, setLastSynced] = useState<string | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [profile, setProfile] = useState<any>(null)
  const [requests, setRequests] = useState<any[]>([])
  const [announcements, setAnnouncements] = useState<any[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [lastMessage, setLastMessage] = useState<any>(null)
  const [completionPercent, setCompletionPercent] = useState(0)
  const [missingFields, setMissingFields] = useState<string[]>([])

  const computeCompletion = useCallback((profileData: any) => {
    if (!profileData) return
    const normalizedProfile = {
      ...profileData,
      fullname: profileData.fullname || profileData.full_name || '',
    }
    const fields = [
      { key: 'fullname', label: 'Full Name' },
      { key: 'contact', label: 'Contact Number' },
      { key: 'address', label: 'Address' },
      { key: 'birthday', label: 'Birthday' },
      { key: 'civil_status', label: 'Civil Status' },
      { key: 'valid_id_uploaded', label: 'Valid ID' },
    ]
    const missing = fields.filter((f) => !normalizedProfile[f.key]).map((f) => f.label)
    setMissingFields(missing)
    setCompletionPercent(Math.round(((fields.length - missing.length) / fields.length) * 100))
  }, [])

  const hydrateFromCache = useCallback(
    (uid: string) => {
      try {
        const raw = localStorage.getItem(`lamion_dashboard_cache_${uid}`)
        if (!raw) return false
        const parsed = JSON.parse(raw)
        if (parsed.profile) {
          setProfile(parsed.profile)
          computeCompletion(parsed.profile)
        }
        if (parsed.requests) setRequests(parsed.requests)
        if (parsed.announcements) setAnnouncements(parsed.announcements)
        if (typeof parsed.unreadCount === 'number') setUnreadCount(parsed.unreadCount)
        if (parsed.lastMessage) setLastMessage(parsed.lastMessage)
        if (parsed.cachedAt) setLastSynced(parsed.cachedAt)
        return true
      } catch {
        return false
      }
    },
    [computeCompletion]
  )

  const loadDashboard = useCallback(async () => {
    const offlineNow = typeof navigator !== 'undefined' ? !navigator.onLine : false
    setIsOffline(offlineNow)

    // 1. Read persisted session first so offline reloads stay logged in
    const {
      data: { session },
    } = await supabase.auth.getSession()

    let activeUser = session?.user || null
    if (!activeUser && !offlineNow) {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      activeUser = user
    }

    if (!activeUser) {
      router.replace('/login')
      return
    }

    setUserId(activeUser.id)

    // Immediately show cached data if available while fetching fresh records
    hydrateFromCache(activeUser.id)

    // Check cached role first for offline staff redirect
    const cachedRole =
      activeUser.email?.toLowerCase() === 'mchaeldeleon@gmail.com'
        ? 'super_admin'
        : (localStorage.getItem('userRole') || '').toLowerCase().trim()

    if (cachedRole === 'treasurer') {
      router.replace('/dashboard/admin/payments')
      return
    }
    if (['super_admin', 'admin', 'captain', 'secretary', 'staff'].includes(cachedRole)) {
      router.replace('/dashboard/admin')
      return
    }

    if (offlineNow) {
      setLoading(false)
      return
    }

    try {
      // 2. Fetch live profile & verify role
      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', activeUser.id)
        .maybeSingle()

      if (profileErr) throw profileErr

      const currentRole =
        activeUser.email?.toLowerCase() === 'mchaeldeleon@gmail.com'
          ? 'super_admin'
          : (profileData?.role || 'resident').toLowerCase().trim()

      localStorage.setItem('userRole', currentRole)
      localStorage.setItem('user_role', currentRole)

      if (currentRole === 'treasurer') {
        router.replace('/dashboard/admin/payments')
        return
      }
      if (['super_admin', 'admin', 'captain', 'secretary', 'staff'].includes(currentRole)) {
        router.replace('/dashboard/admin')
        return
      }

      setProfile(profileData)
      computeCompletion(profileData)

      // 3. Requests
      const { data: requestsData } = await supabase
        .from('document_requests')
        .select('*')
        .eq('user_id', activeUser.id)
        .order('date_requested', { ascending: false })
      const safeRequests = requestsData || []
      setRequests(safeRequests)

      // 4. Announcements (latest 3)
      const { data: announcementsData } = await supabase
        .from('announcements')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(3)
      const safeAnnouncements = announcementsData || []
      setAnnouncements(safeAnnouncements)

      // 5. Messages (unread)
      const { data: msgsData } = await supabase
        .from('messages')
        .select('*')
        .eq('receiver_id', activeUser.id)
        .order('created_at', { ascending: false })

      let unread = 0
      let latestMsg = null
      if (msgsData) {
        unread = msgsData.filter((m) => !m.is_read).length
        setUnreadCount(unread)
        if (msgsData.length > 0) {
          latestMsg = msgsData[0]
          setLastMessage(latestMsg)
        }
      }

      // 6. Save snapshot to localStorage for offline viewing
      const nowIso = new Date().toISOString()
      setLastSynced(nowIso)
      localStorage.setItem(
        `lamion_dashboard_cache_${activeUser.id}`,
        JSON.stringify({
          profile: profileData,
          requests: safeRequests,
          announcements: safeAnnouncements,
          unreadCount: unread,
          lastMessage: latestMsg,
          cachedAt: nowIso,
        })
      )
    } catch {
      // Network dropped mid-request: fall back to offline mode with cached data
      setIsOffline(true)
      hydrateFromCache(activeUser.id)
    }

    setLoading(false)
  }, [router, computeCompletion, hydrateFromCache])

  useEffect(() => {
    loadDashboard()

    const handleOnline = () => {
      setIsOffline(false)
      loadDashboard()
    }
    const handleOffline = () => setIsOffline(true)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [loadDashboard])

  if (loading) return <div className="p-8 text-center text-gray-500">Loading dashboard...</div>

  const activeRequests = requests.filter((r) =>
    ['Pending', 'Approved', 'Ready for Pickup'].includes(r.status)
  )
  const approvedDocs = requests.filter((r) => r.status === 'Released')
  const pendingRequests = requests.filter((r) => r.status === 'Pending')
  const displayName = profile?.fullname || profile?.full_name || 'Resident'

  const activities = [
    ...requests.slice(0, 3).map((r) => ({
      type: 'request',
      icon: r.status === 'Released' ? CheckCircle2 : r.status === 'Rejected' ? XCircle : Clock,
      color:
        r.status === 'Released'
          ? 'text-green-600 bg-green-100'
          : r.status === 'Rejected'
          ? 'text-red-600 bg-red-100'
          : 'text-yellow-600 bg-yellow-100',
      text: `${r.document_type} — ${r.status}`,
      date: new Date(r.date_requested),
    })),
    ...announcements.slice(0, 2).map((a) => ({
      type: 'announcement',
      icon: Megaphone,
      color: 'text-[#0A3A2A] bg-[#E8F5F1]',
      text: `Announcement: ${a.title}`,
      date: new Date(a.created_at),
    })),
  ]
    .sort((a, b) => b.date.getTime() - a.date.getTime())
    .slice(0, 5)

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-20">
      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2.5">
            <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>Offline Mode:</strong> Showing your saved Resident ID and cached records
              {lastSynced ? ` (Last synced ${new Date(lastSynced).toLocaleString()})` : ''}.
              Submitting new requests requires an internet connection.
            </span>
          </div>
          <button
            onClick={() => loadDashboard()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg font-bold shrink-0 self-start sm:self-auto"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Retry Connection
          </button>
        </div>
      )}

      {/* Welcome Card (Digital Resident ID) */}
      <div className="bg-gradient-to-r from-[#0A3A2A] to-[#155A43] rounded-xl p-6 text-white">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-4">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={displayName}
                className="w-16 h-16 rounded-full object-cover border-2 border-white/30 shrink-0 shadow-md"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-white/15 border-2 border-white/25 flex items-center justify-center text-2xl font-bold text-white shrink-0">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}

            <div>
              <p className="text-sm text-green-200">Welcome back,</p>
              <h1 className="text-3xl font-bold mt-0.5">{displayName}</h1>
              <div className="flex flex-wrap items-center gap-4 mt-2 text-sm text-green-100">
                <span className="flex items-center gap-1">
                  <User className="w-4 h-4" /> ID: {userId?.slice(0, 8).toUpperCase()}
                </span>
                <span className="flex items-center gap-1">
                  <CheckCircle2 className="w-4 h-4" /> {profile?.verification_status || 'Pending'} Resident
                </span>
              </div>
            </div>
          </div>

          <Link
            href="/dashboard/requests/new"
            className="bg-white text-[#0A3A2A] px-4 py-2 rounded-lg font-bold text-sm hover:bg-gray-100 transition-colors flex items-center gap-2 shrink-0"
          >
            <Plus className="w-4 h-4" /> New Request
          </Link>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          label="Active Requests"
          value={activeRequests.length}
          icon={Clock}
          color="text-blue-600 bg-blue-50"
        />
        <StatCard
          label="Approved Documents"
          value={approvedDocs.length}
          icon={CheckCircle2}
          color="text-green-600 bg-green-50"
        />
        <StatCard
          label="Pending Requests"
          value={pendingRequests.length}
          icon={AlertCircle}
          color="text-yellow-600 bg-yellow-50"
        />
        <StatCard
          label="Total Requests"
          value={requests.length}
          icon={TrendingUp}
          color="text-[#0A3A2A] bg-[#E8F5F1]"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT COLUMN (2/3) */}
        <div className="lg:col-span-2 space-y-6">
          {/* Current Request Status */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-[#0A3A2A]" /> Current Requests
              </h2>
              <Link
                href="/dashboard/requests"
                className="text-sm font-semibold text-[#0A3A2A] hover:underline flex items-center gap-1"
              >
                View All <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {activeRequests.length === 0 ? (
              <div className="text-center py-8">
                <FileText className="w-10 h-10 text-gray-300 mx-auto mb-2" />
                <p className="text-sm text-gray-500">No active requests.</p>
                <Link
                  href="/dashboard/requests/new"
                  className="text-sm font-semibold text-[#0A3A2A] hover:underline mt-2 inline-block"
                >
                  Request a document
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {activeRequests.slice(0, 3).map((req) => (
                  <Link
                    key={req.id}
                    href="/dashboard/requests"
                    className="block p-3 border border-gray-200 rounded-lg hover:bg-gray-50"
                  >
                    <div className="flex justify-between items-center">
                      <div>
                        <p className="font-bold text-sm text-gray-900">{req.document_type}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {new Date(req.date_requested).toLocaleDateString()}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                          req.status === 'Approved'
                            ? 'bg-blue-100 text-blue-700'
                            : req.status === 'Ready for Pickup'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-yellow-100 text-yellow-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Recent Activity Feed */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <Clock className="w-5 h-5 text-[#0A3A2A]" /> Recent Activity
            </h2>
            {activities.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">No activity yet.</p>
            ) : (
              <div className="space-y-3">
                {activities.map((act, idx) => {
                  const Icon = act.icon
                  return (
                    <div key={idx} className="flex items-start gap-3">
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${act.color}`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 border-b border-gray-100 pb-3 last:border-0">
                        <p className="text-sm font-medium text-gray-900">{act.text}</p>
                        <p className="text-xs text-gray-500 mt-0.5">
                          {act.date.toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Latest Announcements */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#0A3A2A]" /> Latest Announcements
              </h2>
              <Link
                href="/dashboard/announcements"
                className="text-sm font-semibold text-[#0A3A2A] hover:underline flex items-center gap-1"
              >
                View All <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {announcements.length === 0 ? (
              <p className="text-sm text-gray-500 text-center py-4">No announcements yet.</p>
            ) : (
              <div className="space-y-3">
                {announcements.map((a) => (
                  <div key={a.id} className="p-3 border border-gray-100 rounded-lg">
                    <div className="flex justify-between items-start mb-1">
                      <p className="font-bold text-sm text-gray-900">{a.title}</p>
                      <span className="text-xs bg-[#E8F5F1] text-[#0A3A2A] px-2 py-0.5 rounded font-semibold">
                        {a.category}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500">
                      {new Date(a.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (1/3) */}
        <div className="space-y-6">
          {/* Messages Card */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <MessageSquare className="w-5 h-5 text-[#0A3A2A]" /> Messages
            </h2>
            {unreadCount > 0 && (
              <div className="bg-[#0A3A2A] text-white px-3 py-1 rounded-full text-xs font-bold inline-block mb-3">
                {unreadCount} unread
              </div>
            )}
            {lastMessage ? (
              <div className="bg-gray-50 p-3 rounded-lg mb-3">
                <p className="text-xs font-bold text-gray-500 uppercase mb-1">Last Message</p>
                <p className="text-sm text-gray-700 italic">"{lastMessage.content}"</p>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mb-3">No messages yet.</p>
            )}
            <Link
              href="/dashboard/messages"
              className="block w-full text-center bg-[#E8F5F1] text-[#0A3A2A] py-2 rounded-lg font-semibold text-sm hover:bg-[#d0ebe1] transition-colors"
            >
              Open Chat
            </Link>
          </div>

          {/* Profile Completion */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2 mb-4">
              <User className="w-5 h-5 text-[#0A3A2A]" /> Profile Completion
            </h2>
            <div className="flex items-center justify-between mb-2">
              <span className="text-3xl font-bold text-[#0A3A2A]">{completionPercent}%</span>
              <Link
                href="/dashboard/profile"
                className="text-xs font-semibold text-[#0A3A2A] hover:underline"
              >
                Update
              </Link>
            </div>
            <div className="w-full bg-gray-100 rounded-full h-2 mb-3">
              <div
                className={`h-2 rounded-full transition-all ${
                  completionPercent === 100 ? 'bg-green-500' : 'bg-[#0A3A2A]'
                }`}
                style={{ width: `${completionPercent}%` }}
              ></div>
            </div>
            {missingFields.length > 0 && (
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase mb-2">Missing:</p>
                <ul className="space-y-1">
                  {missingFields.map((f) => (
                    <li key={f} className="text-xs text-orange-600 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Quick Actions */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Quick Actions</h2>
            <div className="space-y-2">
              <QuickAction
                href="/dashboard/requests/new"
                icon={Plus}
                label="Request Document"
                color="text-blue-600 bg-blue-50"
              />
              <QuickAction
                href="/dashboard/requests"
                icon={FileText}
                label="Track Requests"
                color="text-yellow-600 bg-yellow-50"
              />
              <QuickAction
                href="/dashboard/profile"
                icon={User}
                label="Update Profile"
                color="text-green-600 bg-green-50"
              />
              <QuickAction
                href="/dashboard/messages"
                icon={MessageSquare}
                label="Contact Barangay"
                color="text-purple-600 bg-purple-50"
              />
            </div>
          </div>

          {/* Barangay Info Card */}
          <div className="bg-[#E8F5F1] p-6 rounded-xl border border-[#0A3A2A]/20">
            <h2 className="text-lg font-bold text-[#0A3A2A] flex items-center gap-2 mb-4">
              <MapPin className="w-5 h-5" /> Barangay Lamion
            </h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-gray-700">
                <Clock className="w-4 h-4 text-[#0A3A2A]" />
                <span>Mon-Fri, 8:00 AM - 5:00 PM</span>
              </div>
              <div className="flex items-center gap-2 text-gray-700">
                <Phone className="w-4 h-4 text-[#0A3A2A]" />
                <span>0912-345-6789</span>
              </div>
              <div className="flex items-center gap-2 text-gray-700">
                <Mail className="w-4 h-4 text-[#0A3A2A]" />
                <span>lamion@barangay.gov.ph</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
  color,
}: {
  label: string
  value: number
  icon: any
  color: string
}) {
  return (
    <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${color} mb-3`}>
        <Icon className="w-5 h-5" />
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs font-medium text-gray-500 mt-1">{label}</p>
    </div>
  )
}

function QuickAction({
  href,
  icon: Icon,
  label,
  color,
}: {
  href: string
  icon: any
  label: string
  color: string
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors"
    >
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
        <Icon className="w-4 h-4" />
      </div>
      <span className="text-sm font-medium text-gray-900">{label}</span>
    </Link>
  )
}