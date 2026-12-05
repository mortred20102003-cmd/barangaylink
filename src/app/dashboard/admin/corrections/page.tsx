'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import {
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  Search,
  AlertCircle,
} from 'lucide-react'

interface CorrectionRequest {
  id: string
  user_id: string
  field_name: string
  current_value?: string
  requested_value: string
  reason?: string
  status: string
  remarks?: string
  created_at?: string
  resident_name?: string
  resident_email?: string
}

const FIELD_LABELS: Record<string, string> = {
  fullname: 'Full Name',
  full_name: 'Full Name',
  birthday: 'Date of Birth',
  birth_date: 'Date of Birth',
  birthdate: 'Date of Birth',
  address: 'Residential Address',
  purok: 'Purok / Sitio',
  contact_number: 'Contact Number',
  phone: 'Contact Number',
  civil_status: 'Civil Status',
  gender: 'Sex / Gender',
}

const DB_COLUMN_MAP: Record<string, string> = {
  fullname: 'full_name',
  full_name: 'full_name',
  birthday: 'birth_date',
  birth_date: 'birth_date',
  birthdate: 'birth_date',
  address: 'address',
  purok: 'purok',
  contact_number: 'contact_number',
  phone: 'contact_number',
  civil_status: 'civil_status',
  gender: 'gender',
}

export default function AdminCorrectionsPage() {
  const [items, setItems] = useState<CorrectionRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Pending' | 'Approved' | 'Rejected'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [adminName, setAdminName] = useState('Barangay Admin')

  const fetchCorrections = useCallback(async () => {
    setErrorMsg(null)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      const { data: me } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .single()
      if (me?.full_name) setAdminName(me.full_name)
    }

    const { data: corrData, error: corrError } = await supabase
      .from('correction_requests')
      .select('*')

    if (corrError) {
      setErrorMsg(corrError.message)
      setLoading(false)
      return
    }

    const { data: profilesData } = await supabase
      .from('profiles')
      .select('*')

    const profileMap = new Map<string, any>()
    ;(profilesData || []).forEach((p: any) => {
      profileMap.set(p.id, p)
    })

    const enriched: CorrectionRequest[] = (corrData || []).map((row: any) => {
      const prof = row.user_id ? profileMap.get(row.user_id) : undefined
      const mappedCol = DB_COLUMN_MAP[row.field_name] || row.field_name
      const currentVal =
        row.current_value ||
        (prof ? prof[mappedCol] ?? prof[row.field_name] : '') ||
        '—'

      return {
        ...row,
        resident_name: prof?.full_name || prof?.fullname || prof?.email || 'Resident',
        resident_email: prof?.email || '',
        current_value: currentVal,
      }
    })

    enriched.sort((a, b) => {
      const dateA = new Date(a.created_at || 0).getTime()
      const dateB = new Date(b.created_at || 0).getTime()
      return dateB - dateA
    })

    setItems(enriched)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchCorrections()
  }, [fetchCorrections])

  const handleDecision = async (item: CorrectionRequest, decision: 'Approved' | 'Rejected') => {
    if (processingId) return

    let rejectRemarks = ''
    if (decision === 'Rejected') {
      const input = window.prompt('Enter reason for rejecting this profile correction:')
      if (input === null) return
      rejectRemarks = input.trim() || 'Insufficient supporting proof.'
    }

    setProcessingId(item.id)

    // 1. If approved, update the resident's profile column
    if (decision === 'Approved' && item.user_id) {
      const targetColumn = DB_COLUMN_MAP[item.field_name] || item.field_name
      const { error: profError } = await supabase
        .from('profiles')
        .update({ [targetColumn]: item.requested_value })
        .eq('id', item.user_id)

      // Fallback if the profiles table uses the exact field_name (e.g., 'birthday' instead of 'birth_date')
      if (profError && targetColumn !== item.field_name) {
        const { error: fallbackError } = await supabase
          .from('profiles')
          .update({ [item.field_name]: item.requested_value })
          .eq('id', item.user_id)

        if (fallbackError) {
          alert('Could not update resident profile: ' + fallbackError.message)
          setProcessingId(null)
          return
        }
      } else if (profError) {
        alert('Could not update resident profile: ' + profError.message)
        setProcessingId(null)
        return
      }
    }

    // 2. Update the correction ticket status in correction_requests
    const { error: updateError } = await supabase
      .from('correction_requests')
      .update({
        status: decision,
        ...(rejectRemarks ? { remarks: rejectRemarks } : {}),
      })
      .eq('id', item.id)

    if (updateError) {
      alert('Failed to update correction request: ' + updateError.message)
      setProcessingId(null)
      return
    }

    // 3. Audit log & resident notification
    await supabase.from('audit_logs').insert({
      action: `Profile correction (${FIELD_LABELS[item.field_name] || item.field_name}) ${decision.toLowerCase()} for ${item.resident_name}`,
      user_name: adminName,
      reference_number: item.id.slice(0, 8).toUpperCase(),
    })

    if (item.user_id) {
      await supabase.from('notifications').insert({
        user_id: item.user_id,
        title: `Profile Correction ${decision}`,
        message:
          decision === 'Approved'
            ? `Your request to update ${FIELD_LABELS[item.field_name] || item.field_name} to "${item.requested_value}" has been approved.`
            : `Your request to update ${FIELD_LABELS[item.field_name] || item.field_name} was rejected. Reason: ${rejectRemarks}`,
        is_read: false,
      })
    }

    setProcessingId(null)
    fetchCorrections()
  }

  const filteredItems = items.filter((item) => {
    const matchesStatus =
      filterStatus === 'ALL' ||
      (item.status || 'Pending').toLowerCase() === filterStatus.toLowerCase()

    const q = searchTerm.toLowerCase()
    const matchesSearch =
      !q ||
      item.resident_name?.toLowerCase().includes(q) ||
      item.resident_email?.toLowerCase().includes(q) ||
      item.field_name?.toLowerCase().includes(q) ||
      item.requested_value?.toLowerCase().includes(q)

    return matchesStatus && matchesSearch
  })

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading profile correction requests...</div>
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Profile Correction Requests</h1>
        <p className="text-sm text-gray-500">
          Review and verify resident requests to update civil registry and profile information.
        </p>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 flex items-center gap-2.5 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>Database error: {errorMsg}</span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'Pending', 'Approved', 'Rejected'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                filterStatus === status
                  ? 'bg-[#0A3A2A] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {status === 'ALL' ? `All Requests (${items.length})` : status}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search resident or new value..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
          />
        </div>
      </div>

      {/* Correction Cards */}
      {filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-2">
          <UserCheck className="w-10 h-10 text-gray-300 mx-auto" />
          <p className="text-gray-600 font-medium">No profile correction requests found.</p>
          <p className="text-xs text-gray-400">
            Submitted changes from resident profiles will appear here for approval.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const status = item.status || 'Pending'
            const isPending = status.toLowerCase() === 'pending'

            return (
              <div
                key={item.id}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-gray-900 text-base">{item.resident_name}</h2>
                    {item.resident_email && (
                      <span className="text-xs text-gray-400">({item.resident_email})</span>
                    )}
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                        status === 'Approved'
                          ? 'bg-[#DCFCE7] text-green-800'
                          : status === 'Rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-[#FEF08A] text-amber-900'
                      }`}
                    >
                      {status === 'Approved' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : status === 'Rejected' ? (
                        <XCircle className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      {status}
                    </span>
                  </div>

                  <div className="bg-gray-50 rounded-xl p-3 border border-gray-100 text-xs space-y-1">
                    <p className="text-gray-500">
                      Field to Update:{' '}
                      <span className="font-bold text-gray-900">
                        {FIELD_LABELS[item.field_name] || item.field_name}
                      </span>
                    </p>
                    <p className="text-gray-500">
                      Current Profile Value:{' '}
                      <span className="font-medium text-gray-700">{item.current_value}</span>
                    </p>
                    <p className="text-gray-500">
                      Requested New Value:{' '}
                      <span className="font-bold text-[#0A3A2A]">{item.requested_value}</span>
                    </p>
                    {item.reason && (
                      <p className="text-gray-500 pt-1">
                        Reason: <span className="italic text-gray-700">"{item.reason.trim()}"</span>
                      </p>
                    )}
                  </div>

                  <p className="text-[11px] text-gray-400">
                    Submitted:{' '}
                    {item.created_at ? new Date(item.created_at).toLocaleString() : 'Recent'}
                  </p>
                </div>

                {/* Action Buttons */}
                {isPending && (
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      onClick={() => handleDecision(item, 'Approved')}
                      disabled={processingId === item.id}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-xs font-bold hover:bg-[#155A43] transition disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {processingId === item.id ? 'Saving...' : 'Approve & Update'}
                    </button>
                    <button
                      onClick={() => handleDecision(item, 'Rejected')}
                      disabled={processingId === item.id}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-50 text-red-700 border border-red-200 rounded-xl text-xs font-bold hover:bg-red-100 transition disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> Reject
                    </button>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}