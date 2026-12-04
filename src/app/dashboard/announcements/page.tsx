'use client'

import { useState, useEffect, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import { Megaphone, Pin, Search, Calendar, Sparkles } from 'lucide-react'

interface Announcement {
  id: string
  title: string
  content: string
  category: string
  created_by?: string
  created_at: string
  updated_at?: string
  is_pinned?: boolean
}

const CATEGORIES = ['General', 'Event', 'Cleanup Drive', 'Health', 'Emergency']

const CATEGORY_STYLES: Record<string, string> = {
  General: 'bg-[#E8F5F1] text-[#0A3A2A] border-[#0A3A2A]/20',
  Event: 'bg-purple-100 text-purple-800 border-purple-200',
  'Cleanup Drive': 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Health: 'bg-blue-100 text-blue-800 border-blue-200',
  Emergency: 'bg-red-100 text-red-800 border-red-200',
}

export default function AnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')

  const fetchAnnouncements = async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })

    if (data) setAnnouncements(data)
    setLoading(false)
  }

  useEffect(() => {
    fetchAnnouncements()

    // Subscribe to live announcement updates
    const channel = supabase
      .channel('resident-announcements-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => {
          fetchAnnouncements()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  const isRecent = (dateStr: string) => {
    const diffHours = (Date.now() - new Date(dateStr).getTime()) / (1000 * 60 * 60)
    return diffHours >= 0 && diffHours <= 48
  }

  const filteredAnnouncements = useMemo(() => {
    return announcements.filter((a) => {
      const matchesCategory = selectedCategory === 'All' || a.category === selectedCategory
      const matchesSearch =
        a.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.content.toLowerCase().includes(searchQuery.toLowerCase())
      return matchesCategory && matchesSearch
    })
  }, [announcements, selectedCategory, searchQuery])

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="h-9 w-64 bg-gray-200 rounded-lg animate-pulse" />
        <div className="h-14 bg-white rounded-2xl border border-gray-200 animate-pulse" />
        <div className="h-36 bg-white rounded-2xl border border-gray-200 animate-pulse" />
        <div className="h-36 bg-white rounded-2xl border border-gray-200 animate-pulse" />
      </div>
    )
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-[#0A3A2A]">Barangay Announcements</h1>
        <p className="text-gray-500 mt-1">
          Stay updated with official advisories, events, and community news.
        </p>
      </div>

      {/* Search & Category Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row gap-3 justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search announcements..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {['All', ...CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                selectedCategory === cat
                  ? 'bg-[#0A3A2A] text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-[#E8F5F1] hover:text-[#0A3A2A]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Announcements Feed */}
      {filteredAnnouncements.length === 0 ? (
        <div className="bg-white p-12 text-center rounded-2xl border border-gray-200 shadow-sm">
          <Megaphone className="w-12 h-12 text-gray-300 mx-auto mb-4" />
          <p className="text-gray-700 font-semibold">No announcements available</p>
          <p className="text-sm text-gray-500 mt-1">
            {announcements.length === 0
              ? 'Check back later for official updates from your barangay.'
              : 'No announcements match your current filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAnnouncements.map((a) => (
            <article
              key={a.id}
              className={`bg-white p-6 rounded-2xl border shadow-sm transition ${
                a.is_pinned
                  ? 'border-[#0A3A2A] ring-1 ring-[#0A3A2A]/15 bg-gradient-to-br from-white to-[#E8F5F1]/30'
                  : 'border-gray-200'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                {a.is_pinned && (
                  <span className="inline-flex items-center gap-1 text-xs font-bold bg-[#0A3A2A] text-white px-2.5 py-0.5 rounded-lg">
                    <Pin className="w-3 h-3" /> Pinned Advisory
                  </span>
                )}
                <span
                  className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${
                    CATEGORY_STYLES[a.category] || CATEGORY_STYLES.General
                  }`}
                >
                  {a.category}
                </span>
                {isRecent(a.created_at) && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-lg">
                    <Sparkles className="w-3 h-3" /> New
                  </span>
                )}
              </div>

              <h2 className="text-xl font-bold text-gray-900 mt-2.5">{a.title}</h2>

              <div className="flex items-center gap-2 text-xs text-gray-500 mt-1">
                <Calendar className="w-3.5 h-3.5" />
                <span>
                  {new Date(a.created_at).toLocaleDateString(undefined, {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
                {a.updated_at && a.updated_at !== a.created_at && (
                  <span>• Updated {new Date(a.updated_at).toLocaleDateString()}</span>
                )}
              </div>

              <p className="text-gray-700 mt-3.5 whitespace-pre-wrap leading-relaxed">
                {a.content}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  )
}