'use client'

import { useState, useEffect, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import {
  Megaphone,
  Plus,
  Trash2,
  Pencil,
  Pin,
  Search,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'

interface Announcement {
  id: string
  title: string
  content: string
  category: string
  created_by: string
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

export default function AdminAnnouncementsPage() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)

  // Filter & search states
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')

  // Create / Edit modal states
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingItem, setEditingItem] = useState<Announcement | null>(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState('General')
  const [isPinned, setIsPinned] = useState(false)
  const [saving, setSaving] = useState(false)

  // Delete confirmation & toast feedback
  const [deleteTarget, setDeleteTarget] = useState<Announcement | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 3500)
  }

  useEffect(() => {
    fetchAnnouncements()
  }, [])

  const fetchAnnouncements = async () => {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false })

    if (error) {
      showToast('error', error.message)
    } else if (data) {
      setAnnouncements(data)
    }
    setLoading(false)
  }

  const openCreateModal = () => {
    setEditingItem(null)
    setTitle('')
    setContent('')
    setCategory('General')
    setIsPinned(false)
    setIsModalOpen(true)
  }

  const openEditModal = (item: Announcement) => {
    setEditingItem(item)
    setTitle(item.title)
    setContent(item.content)
    setCategory(item.category)
    setIsPinned(Boolean(item.is_pinned))
    setIsModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    if (editingItem) {
      const { error } = await supabase
        .from('announcements')
        .update({
          title,
          content,
          category,
          is_pinned: isPinned,
          updated_at: new Date().toISOString(),
        })
        .eq('id', editingItem.id)

      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', 'Announcement updated successfully.')
        setIsModalOpen(false)
        fetchAnnouncements()
      }
    } else {
      const { data: { user } } = await supabase.auth.getUser()

      const { error } = await supabase.from('announcements').insert({
        title,
        content,
        category,
        is_pinned: isPinned,
        created_by: user?.email || 'Admin',
      })

      if (error) {
        showToast('error', error.message)
      } else {
        showToast('success', 'Announcement posted and residents notified.')
        setIsModalOpen(false)
        fetchAnnouncements()
      }
    }

    setSaving(false)
  }

  const handleTogglePin = async (item: Announcement) => {
    const nextPin = !item.is_pinned
    const { error } = await supabase
      .from('announcements')
      .update({ is_pinned: nextPin })
      .eq('id', item.id)

    if (error) {
      showToast('error', error.message)
    } else {
      showToast('success', nextPin ? 'Announcement pinned to top.' : 'Announcement unpinned.')
      fetchAnnouncements()
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)

    const { error } = await supabase
      .from('announcements')
      .delete()
      .eq('id', deleteTarget.id)

    if (error) {
      showToast('error', error.message)
    } else {
      setAnnouncements((prev) => prev.filter((a) => a.id !== deleteTarget.id))
      showToast('success', 'Announcement deleted.')
    }

    setDeleting(false)
    setDeleteTarget(null)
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
      <AdminGuard>
        <div className="max-w-5xl mx-auto space-y-4 p-4">
          <div className="h-10 w-64 bg-gray-200 rounded-lg animate-pulse" />
          <div className="h-32 bg-white rounded-2xl border border-gray-200 animate-pulse" />
          <div className="h-32 bg-white rounded-2xl border border-gray-200 animate-pulse" />
        </div>
      </AdminGuard>
    )
  }

  return (
    <AdminGuard>
      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${
            toast.type === 'success'
              ? 'bg-[#DCFCE7] text-[#0A3A2A] border-[#0A3A2A]/20'
              : 'bg-[#FEE2E2] text-red-900 border-red-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-[#0A3A2A]">Announcements</h1>
            <p className="text-gray-500 mt-1">
              Publish, pin, and manage barangay advisories for residents.
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-[#0A3A2A] text-white px-4 py-2.5 rounded-xl font-semibold hover:bg-[#155A43] transition shadow-sm"
          >
            <Plus className="w-4 h-4" /> Create Announcement
          </button>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-gray-200 shadow-sm flex flex-col md:flex-row gap-3 justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search announcements by title or keyword..."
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

        {/* Announcements List */}
        {filteredAnnouncements.length === 0 ? (
          <div className="bg-white p-12 text-center rounded-2xl border border-gray-200 shadow-sm">
            <Megaphone className="w-12 h-12 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-700 font-semibold">No announcements found</p>
            <p className="text-sm text-gray-500 mt-1">
              {announcements.length === 0
                ? 'Create your first announcement to notify residents.'
                : 'Try clearing your search or selecting a different category.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredAnnouncements.map((a) => (
              <div
                key={a.id}
                className={`bg-white p-6 rounded-2xl border shadow-sm transition ${
                  a.is_pinned
                    ? 'border-[#0A3A2A] ring-1 ring-[#0A3A2A]/15'
                    : 'border-gray-200'
                }`}
              >
                <div className="flex justify-between items-start gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      {a.is_pinned && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold bg-[#0A3A2A] text-white px-2.5 py-0.5 rounded-lg">
                          <Pin className="w-3 h-3" /> Pinned
                        </span>
                      )}
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-lg border ${
                          CATEGORY_STYLES[a.category] || CATEGORY_STYLES.General
                        }`}
                      >
                        {a.category}
                      </span>
                    </div>

                    <h2 className="text-xl font-bold text-gray-900 pt-1">{a.title}</h2>
                    <p className="text-xs text-gray-500">
                      Posted {new Date(a.created_at).toLocaleDateString()} • by {a.created_by}
                      {a.updated_at &&
                        a.updated_at !== a.created_at &&
                        ` • Edited ${new Date(a.updated_at).toLocaleDateString()}`}
                    </p>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleTogglePin(a)}
                      title={a.is_pinned ? 'Unpin announcement' : 'Pin to top'}
                      className={`p-2 rounded-lg transition ${
                        a.is_pinned
                          ? 'text-[#0A3A2A] bg-[#E8F5F1]'
                          : 'text-gray-400 hover:text-[#0A3A2A] hover:bg-gray-100'
                      }`}
                    >
                      <Pin className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => openEditModal(a)}
                      title="Edit announcement"
                      className="p-2 rounded-lg text-gray-500 hover:text-[#0A3A2A] hover:bg-gray-100 transition"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(a)}
                      title="Delete announcement"
                      className="p-2 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <p className="text-gray-700 mt-3 whitespace-pre-wrap leading-relaxed">
                  {a.content}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-lg p-6 relative shadow-xl">
            <button
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X className="w-6 h-6" />
            </button>
            <h2 className="text-xl font-bold text-[#0A3A2A] mb-4">
              {editingItem ? 'Edit Announcement' : 'Create Announcement'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                  placeholder="e.g., Barangay Assembly & Medical Mission"
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-1">Content</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  required
                  rows={4}
                  placeholder="Write the announcement details, date, time, and location..."
                  className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isPinned}
                  onChange={(e) => setIsPinned(e.target.checked)}
                  className="w-4 h-4 rounded text-[#0A3A2A] focus:ring-[#0A3A2A]"
                />
                <span className="text-sm font-medium text-gray-800">
                  Pin this announcement to the top of resident feeds
                </span>
              </label>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 bg-[#0A3A2A] text-white py-2.5 rounded-xl font-semibold hover:bg-[#155A43] disabled:opacity-50 transition"
                >
                  {saving
                    ? 'Saving...'
                    : editingItem
                    ? 'Save Changes'
                    : 'Post Announcement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-gray-900">Delete Announcement?</h3>
            <p className="text-sm text-gray-600">
              Are you sure you want to remove{' '}
              <span className="font-semibold text-gray-900">"{deleteTarget.title}"</span>? This
              action cannot be undone.
            </p>
            <div className="flex gap-3 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 py-2 rounded-xl border border-gray-300 text-gray-700 font-semibold hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 py-2 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminGuard>
  )
}