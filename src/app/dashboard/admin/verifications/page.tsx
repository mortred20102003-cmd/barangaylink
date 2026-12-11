'use client'

import { useState, useEffect } from 'react'
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  User,
  ClipboardCheck,
  Eye,
  X,
  History,
  Search,
  AlertCircle,
} from 'lucide-react'
import { supabase } from '../../../../lib/supabase'
import AdminGuard from '../../../../components/AdminGuard'

export default function VerificationsPage() {
  const [pendingUsers, setPendingUsers] = useState<any[]>([])
  const [historyLogs, setHistoryLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<'pending' | 'history'>('pending')
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [notes, setNotes] = useState<{ [key: string]: string }>({})
  const [checklists, setChecklists] = useState<{ [key: string]: any }>({})
  const [viewingIdUrl, setViewingIdUrl] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  const resolveIdUrl = async (rawPath?: string | null): Promise<string | null> => {
    if (!rawPath) return null
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://')) {
      return rawPath
    }
    // Attempt signed/public URL from common Supabase Storage buckets if stored as a relative path
    for (const bucket of ['valid-ids', 'ids', 'documents', 'avatars']) {
      const { data } = await supabase.storage.from(bucket).createSignedUrl(rawPath, 3600)
      if (data?.signedUrl) return data.signedUrl
    }
    return rawPath
  }

  const fetchData = async () => {
    setLoading(true)

    // 1. Fetch all profiles so case variations ('Pending' vs 'pending' vs null) are handled safely
    const { data: allProfiles, error: pendingError } = await supabase
      .from('profiles')
      .select('*')

    if (pendingError) {
      console.error('Error fetching profiles:', pendingError)
    } else if (allProfiles) {
      const pending = allProfiles.filter((u: any) => {
        const status = (u.verification_status || 'Pending').toLowerCase()
        const role = (u.role || 'resident').toLowerCase()
        return status === 'pending' && role === 'resident'
      })

      setPendingUsers(pending)

      const initialChecklists: any = {}
      pending.forEach((u: any) => {
        const hasId = Boolean(u.id_url || u.valid_id_url || u.government_id_url)
        initialChecklists[u.id] = {
          recordMatch: false,
          householdFound: false,
          idUploaded: hasId,
          noDuplicate: false,
        }
      })
      setChecklists(initialChecklists)
    }

    // 2. Fetch History Logs + merge with allProfiles
    const { data: history, error: historyError } = await supabase
      .from('verification_history')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(50)

    if (historyError) {
      console.error('Error fetching verification history:', historyError)
    } else if (history) {
      const mergedHistory = history.map((log: any) => {
        const targetId = log.user_id || log.resident_id
        const matchedProfile = allProfiles?.find((p: any) => p.id === targetId)
        const displayName =
          matchedProfile?.full_name ||
          matchedProfile?.fullname ||
          matchedProfile?.email ||
          'Unknown User'

        return {
          ...log,
          profiles: {
            full_name: displayName,
            email: matchedProfile?.email || targetId || '',
          },
        }
      })

      setHistoryLogs(mergedHistory)
    }

    setLoading(false)
  }

  useEffect(() => {
    fetchData()
  }, [])

  const handleChecklistToggle = (userId: string, field: string) => {
    setChecklists((prev) => ({
      ...prev,
      [userId]: {
        ...(prev[userId] || {}),
        [field]: !prev[userId]?.[field],
      },
    }))
  }

  const isChecklistComplete = (userId: string) => {
    const list = checklists[userId]
    if (!list) return false
    return (
      Boolean(list.recordMatch) &&
      Boolean(list.householdFound) &&
      Boolean(list.idUploaded) &&
      Boolean(list.noDuplicate)
    )
  }

  const handleOpenIdModal = async (resident: any) => {
    const rawUrl = resident.id_url || resident.valid_id_url || resident.government_id_url
    if (!rawUrl) {
      setViewingIdUrl('MISSING')
      return
    }
    const resolved = await resolveIdUrl(rawUrl)
    setViewingIdUrl(resolved || 'MISSING')
  }

  const handleVerification = async (
    resident: any,
    status: 'Verified' | 'Rejected'
  ) => {
    const residentId = resident.id

    if (status === 'Verified' && !isChecklistComplete(residentId)) {
      alert('Please complete all 4 checklist items before approving.')
      return
    }

    if (status === 'Rejected' && !notes[residentId]?.trim()) {
      alert('Please enter a rejection reason in Admin Notes before rejecting.')
      return
    }

    if (!confirm(`Are you sure you want to mark this user as ${status}?`)) return

    setSubmittingId(residentId)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setSubmittingId(null)
      return
    }

    const adminNotes =
      notes[residentId]?.trim() ||
      (status === 'Verified'
        ? 'Resident information matched barangay records.'
        : 'Documents missing or invalid.')

    const adminName =
      user.email === 'mchaeldeleon@gmail.com'
        ? 'Barangay Captain'
        : user.email || 'Barangay Admin'

    // 1. Update Profile verification_status
    const { error: profileError } = await supabase
      .from('profiles')
      .update({
        verification_status: status,
        verified_by: user.id,
        verified_at: new Date().toISOString(),
        verification_notes: adminNotes,
      })
      .eq('id', residentId)

    if (profileError) {
      alert('Error updating status: ' + profileError.message)
      setSubmittingId(null)
      return
    }

    // 2. Sync status to public.residents if a matching record exists
    await supabase
      .from('residents')
      .update({ status: status === 'Verified' ? 'Active' : 'Rejected' })
      .eq('user_id', residentId)

    // 3. Insert into verification_history
    const { error: historyError } = await supabase
      .from('verification_history')
      .insert([
        {
          user_id: residentId,
          admin_id: user.id,
          status: status,
          notes: adminNotes,
          created_at: new Date().toISOString(),
        },
      ])

    if (historyError) {
      console.error('History insert error:', historyError)
      alert(
        'Status updated, but failed to save to Verification History: ' +
          historyError.message
      )
      setSubmittingId(null)
      return
    }

    // 4. Send in-app notification to the resident
    await supabase.from('notifications').insert([
      {
        user_id: residentId,
        title:
          status === 'Verified'
            ? 'Account Verification Approved'
            : 'Account Verification Rejected',
        message:
          status === 'Verified'
            ? 'Your Barangay Lamion resident account is now verified. You may now request official documents and clearances.'
            : `Your resident verification was rejected. Reason: ${adminNotes}`,
        is_read: false,
      },
    ])

    // 5. Log in audit_logs for defense traceability
    const { error: auditError } = await supabase.from('audit_logs').insert([
      {
        action: `${status} resident verification`,
        user_name: adminName,
        reference_number: resident.email || residentId,
      },
    ])

    if (auditError) {
      console.error('Audit log insert error:', auditError)
    }

    const newNotes = { ...notes }
    delete newNotes[residentId]
    setNotes(newNotes)

    await fetchData()
    setActiveTab('history')
    setSubmittingId(null)
  }

  const filteredPending = pendingUsers.filter((u) => {
    const q = searchTerm.toLowerCase()
    const name = (u.full_name || u.fullname || '').toLowerCase()
    return !q || name.includes(q) || (u.email || '').toLowerCase().includes(q)
  })

  const filteredHistory = historyLogs.filter((log) => {
    const q = searchTerm.toLowerCase()
    const name = (log.profiles?.full_name || '').toLowerCase()
    const email = (log.profiles?.email || '').toLowerCase()
    return !q || name.includes(q) || email.includes(q) || (log.status || '').toLowerCase().includes(q)
  })

  return (
    <AdminGuard>
      <div className="max-w-6xl mx-auto space-y-6 pb-10">
        {/* Header & Tabs */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Resident Verification</h1>
            <p className="text-gray-500 mt-1">Review and approve new resident accounts.</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search name or email..."
                className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              />
            </div>

            <div className="flex bg-gray-100 p-1 rounded-lg">
              <button
                onClick={() => setActiveTab('pending')}
                className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors ${
                  activeTab === 'pending'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <ClipboardCheck className="w-4 h-4" /> Pending ({pendingUsers.length})
              </button>
              <button
                onClick={() => setActiveTab('history')}
                className={`px-4 py-2 rounded-md text-sm font-semibold flex items-center gap-2 transition-colors ${
                  activeTab === 'history'
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                <History className="w-4 h-4" /> Verification History ({historyLogs.length})
              </button>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="text-center p-8 text-gray-500">Loading data...</div>
        ) : activeTab === 'pending' ? (
          /* --- PENDING TAB --- */
          filteredPending.length === 0 ? (
            <div className="bg-white p-12 rounded-xl border border-gray-200 shadow-sm text-center">
              <CheckCircle className="w-12 h-12 text-green-500 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">All caught up!</h2>
              <p className="text-gray-500 mt-1">
                There are no pending resident verifications matching your filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {filteredPending.map((user) => {
                const displayName = user.full_name || user.fullname || 'Name not provided'
                const hasUploadedId = Boolean(
                  user.id_url || user.valid_id_url || user.government_id_url
                )
                const isResubmitted = Boolean(user.verified_at)

                return (
                  <div
                    key={user.id}
                    className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex flex-col"
                  >
                    {/* Profile Header */}
                    <div className="flex justify-between items-start mb-4 gap-2">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-yellow-100 text-yellow-700 rounded-full flex items-center justify-center font-bold">
                          {displayName !== 'Name not provided' ? (
                            displayName.charAt(0).toUpperCase()
                          ) : (
                            <User className="w-5 h-5" />
                          )}
                        </div>
                        <div>
                          <h3 className="font-bold text-gray-900">{displayName}</h3>
                          <p className="text-sm text-gray-500">{user.email}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {isResubmitted && (
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                            Resubmitted
                          </span>
                        )}
                        <span
                          className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                            hasUploadedId
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {hasUploadedId ? 'ID Attached' : 'No ID File'}
                        </span>
                      </div>
                    </div>

                    {/* Basic Info */}
                    <div className="space-y-1.5 mb-4 text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                      <p>
                        <span className="font-semibold text-gray-800">Address:</span>{' '}
                        {user.address || 'N/A'}
                      </p>
                      <p>
                        <span className="font-semibold text-gray-800">Birthday:</span>{' '}
                        {user.birthday || user.birth_date || 'N/A'}
                      </p>
                      <p>
                        <span className="font-semibold text-gray-800">Contact:</span>{' '}
                        {user.contact || user.contact_number || user.phone || 'N/A'}
                      </p>
                    </div>

                    {/* Interactive Checklist */}
                    <div className="mb-4 border border-gray-200 rounded-lg overflow-hidden">
                      <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 flex justify-between items-center">
                        <span className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                          Verification Checklist
                        </span>
                        <span className="text-xs font-medium text-gray-500">
                          {
                            Object.values(checklists[user.id] || {}).filter(Boolean)
                              .length
                          }
                          /4 Completed
                        </span>
                      </div>
                      <div className="p-3 space-y-2">
                        {[
                          { id: 'recordMatch', label: 'Resident Record Match' },
                          { id: 'householdFound', label: 'Household Record Found' },
                          { id: 'idUploaded', label: 'Valid ID Uploaded' },
                          { id: 'noDuplicate', label: 'No Duplicate Record' },
                        ].map((item) => (
                          <label
                            key={item.id}
                            className="flex items-center gap-3 cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checklists[user.id]?.[item.id] || false}
                              onChange={() => handleChecklistToggle(user.id, item.id)}
                              className="w-4 h-4 text-[#0A3A2A] rounded border-gray-300 focus:ring-[#0A3A2A]"
                            />
                            <span className="text-sm text-gray-700">{item.label}</span>
                          </label>
                        ))}
                      </div>
                      {/* View ID Button */}
                      <div className="px-3 py-2 bg-gray-50 border-t border-gray-200">
                        <button
                          onClick={() => handleOpenIdModal(user)}
                          className="w-full flex items-center justify-center gap-2 py-1.5 text-sm font-semibold text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        >
                          <Eye className="w-4 h-4" /> View Uploaded ID
                        </button>
                      </div>
                    </div>

                    {/* Admin Notes */}
                    <div className="mb-4 flex-1">
                      <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">
                        Admin Notes
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Reason for approval/rejection..."
                        value={notes[user.id] || ''}
                        onChange={(e) =>
                          setNotes({ ...notes, [user.id]: e.target.value })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A]"
                      />
                    </div>

                    {/* Actions */}
                    <div className="flex gap-3 mt-auto">
                      <button
                        onClick={() => handleVerification(user, 'Verified')}
                        disabled={
                          !isChecklistComplete(user.id) || submittingId === user.id
                        }
                        className="flex-1 bg-green-600 text-white py-2 rounded-lg font-semibold hover:bg-green-700 transition-colors flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <CheckCircle className="w-4 h-4" /> Approve
                      </button>
                      <button
                        onClick={() => handleVerification(user, 'Rejected')}
                        disabled={submittingId === user.id}
                        className="flex-1 bg-white border border-red-200 text-red-600 py-2 rounded-lg font-semibold hover:bg-red-50 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        <XCircle className="w-4 h-4" /> Reject
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : (
          /* --- HISTORY TAB --- */
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-gray-600 text-sm">
                  <th className="p-4 font-semibold">Resident</th>
                  <th className="p-4 font-semibold">Status</th>
                  <th className="p-4 font-semibold">Date Verified</th>
                  <th className="p-4 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-gray-500">
                      No verification history found.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((log) => (
                    <tr
                      key={log.id}
                      className="border-b border-gray-100 last:border-0 hover:bg-gray-50"
                    >
                      <td className="p-4 font-medium text-gray-900">
                        {log.profiles?.full_name || log.profiles?.email || 'Unknown User'}
                        {log.profiles?.email && (
                          <div className="text-xs text-gray-500 font-normal">
                            {log.profiles.email}
                          </div>
                        )}
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                            log.status === 'Verified'
                              ? 'bg-green-100 text-green-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {log.status === 'Verified' ? (
                            <CheckCircle className="w-3 h-3" />
                          ) : (
                            <XCircle className="w-3 h-3" />
                          )}
                          {log.status}
                        </span>
                      </td>
                      <td className="p-4 text-sm text-gray-600">
                        {log.created_at
                          ? new Date(log.created_at).toLocaleDateString()
                          : 'N/A'}
                      </td>
                      <td className="p-4 text-sm text-gray-600 max-w-xs truncate">
                        {log.notes}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* --- VIEW ID LIGHTBOX MODAL --- */}
        {viewingIdUrl && (
          <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
            <div className="relative max-w-3xl w-full bg-white rounded-xl overflow-hidden shadow-2xl">
              <div className="flex justify-between items-center p-4 border-b border-gray-200">
                <h3 className="font-bold text-gray-900 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-blue-600" /> Uploaded Valid ID
                </h3>
                <button
                  onClick={() => setViewingIdUrl(null)}
                  className="text-gray-500 hover:text-gray-800 p-1 rounded-lg hover:bg-gray-100"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>
              <div className="p-6 bg-gray-100 flex justify-center items-center min-h-[300px]">
                {viewingIdUrl === 'MISSING' ? (
                  <div className="text-center space-y-2 text-gray-500">
                    <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
                    <p className="font-semibold text-gray-800">No ID Document Uploaded</p>
                    <p className="text-xs">
                      This resident has not attached a valid government ID yet.
                    </p>
                  </div>
                ) : (
                  <img
                    src={viewingIdUrl}
                    alt="Uploaded ID"
                    className="max-h-[70vh] object-contain rounded"
                    onError={(e) => {
                      ;(e.target as HTMLImageElement).src =
                        'https://via.placeholder.com/600x400?text=Image+Not+Found'
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminGuard>
  )
}