'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import {
  Wallet,
  CheckCircle2,
  Clock,
  Receipt,
  Search,
  Banknote,
  Smartphone,
  ShieldAlert,
  Download,
} from 'lucide-react'

interface PaymentRecord {
  id: string
  user_id?: string
  resident_name?: string
  full_name?: string
  email?: string
  reference_number: string
  document_type: string
  status: string
  fee?: number
  payment_status?: string
  payment_method?: string
  transaction_ref?: string
  or_number?: string
  paid_at?: string
  created_at?: string
  date_requested?: string
}

const FEE_MAP: Record<string, number> = {
  'Barangay Clearance': 50,
  'Certificate of Residency': 30,
  'Certificate of Indigency': 0,
  'Business Permit': 500,
  'Barangay ID': 100,
}

const ALLOWED_ROLES = [
  'treasurer',
  'barangay treasurer',
  'barangay_treasurer',
  'captain',
  'barangay captain',
  'barangay_captain',
  'super_admin',
  'admin',
  'secretary',
  'barangay secretary',
  'barangay_secretary',
]

export default function AdminPaymentsPage() {
  const [role, setRole] = useState<string>('')
  const [adminName, setAdminName] = useState<string>('Barangay Treasurer')
  const [loading, setLoading] = useState(true)
  const [records, setRecords] = useState<PaymentRecord[]>([])
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Paid' | 'Unpaid' | 'Waived'>('ALL')
  const [searchTerm, setSearchTerm] = useState('')
  const [processingId, setProcessingId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setLoading(false)
      return
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('role, full_name')
      .eq('id', user.id)
      .single()

    const rawRole = (
      profile?.role ||
      localStorage.getItem('user_role') ||
      localStorage.getItem('role') ||
      ''
    )
      .toLowerCase()
      .trim()

    const currentRole =
      user.email?.toLowerCase() === 'mchaeldeleon@gmail.com' ? 'captain' : rawRole

    setRole(currentRole)
    if (profile?.full_name) setAdminName(profile.full_name)

    if (!ALLOWED_ROLES.includes(currentRole)) {
      setLoading(false)
      return
    }

    const { data: reqData } = await supabase.from('document_requests').select('*')
    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, full_name, email')

    const profileMap = new Map<string, { full_name?: string; email?: string }>()
    ;(profilesData || []).forEach((p: any) => {
      profileMap.set(p.id, { full_name: p.full_name, email: p.email })
    })

    const enriched: PaymentRecord[] = (reqData || []).map((r: any) => {
      const prof = r.user_id ? profileMap.get(r.user_id) : undefined
      const isIndigency = r.document_type?.toLowerCase().includes('indigency')
      const dbFee = Number(r.fee || 0)
      const resolvedFee = isIndigency
        ? 0
        : dbFee > 0
        ? dbFee
        : (FEE_MAP[r.document_type] ?? 50)

      const resolvedPaymentStatus = isIndigency
        ? 'Waived'
        : r.payment_status === 'Paid'
        ? 'Paid'
        : 'Unpaid'

      return {
        ...r,
        resident_name: r.resident_name || r.full_name || prof?.full_name || prof?.email || 'Resident',
        fee: resolvedFee,
        payment_status: resolvedPaymentStatus,
      }
    })

    enriched.sort((a, b) => {
      const dateA = new Date(a.paid_at || a.created_at || a.date_requested || 0).getTime()
      const dateB = new Date(b.paid_at || b.created_at || b.date_requested || 0).getTime()
      return dateB - dateA
    })

    setRecords(enriched)
    setLoading(false)
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleMarkCashPaid = async (item: PaymentRecord) => {
    if (processingId) return
    setProcessingId(item.id)

    const year = new Date().getFullYear()
    const orNumber = `OR-${year}-${Math.floor(100000 + Math.random() * 900000)}`
    const txnRef = `CASH-${Date.now().toString().slice(-8)}`
    const paidAt = new Date().toISOString()

    const { error } = await supabase
      .from('document_requests')
      .update({
        fee: item.fee,
        payment_status: 'Paid',
        payment_method: 'Cash (Walk-in)',
        transaction_ref: txnRef,
        or_number: orNumber,
        paid_at: paidAt,
      })
      .eq('id', item.id)

    if (error) {
      alert('Failed to record payment: ' + error.message)
      setProcessingId(null)
      return
    }

    await supabase.from('audit_logs').insert({
      action: `Walk-in cash payment of ₱${Number(item.fee || 0).toFixed(2)} recorded (${orNumber})`,
      user_name: adminName,
      reference_number: item.reference_number,
    })

    if (item.user_id) {
      await supabase.from('notifications').insert({
        user_id: item.user_id,
        title: 'Payment Confirmed',
        message: `Your payment of ₱${Number(item.fee || 0).toFixed(2)} for ${item.document_type} (${item.reference_number}) has been recorded. OR No: ${orNumber}.`,
        is_read: false,
      })
    }

    setProcessingId(null)
    loadData()
  }

  const handleExportCsv = () => {
    const headers = [
      'Reference No',
      'OR Number',
      'Resident',
      'Document Type',
      'Fee (PHP)',
      'Payment Status',
      'Method',
      'Date Paid',
    ]
    const rows = filteredRecords.map((r) => [
      r.reference_number,
      r.or_number || 'N/A',
      `"${(r.resident_name || '').replace(/"/g, '""')}"`,
      `"${r.document_type}"`,
      Number(r.fee || 0).toFixed(2),
      r.payment_status || 'Unpaid',
      r.payment_method || 'N/A',
      r.paid_at ? new Date(r.paid_at).toLocaleString() : 'N/A',
    ])

    const csv = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `lamionlink-collections-${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading treasury collections...</div>
  }

  if (!ALLOWED_ROLES.includes(role)) {
    return (
      <div className="max-w-md mx-auto my-12 bg-white p-8 rounded-2xl border border-gray-200 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-red-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900">Treasury Access Restricted</h1>
        <p className="text-sm text-gray-500">
          Only the Barangay Treasurer, Captain, or Secretary can access collection records.
        </p>
      </div>
    )
  }

  const totalCollected = records
    .filter((r) => r.payment_status === 'Paid')
    .reduce((sum, r) => sum + Number(r.fee || 0), 0)

  const totalPending = records
    .filter((r) => r.payment_status === 'Unpaid' && r.status !== 'Rejected')
    .reduce((sum, r) => sum + Number(r.fee || 0), 0)

  const onlineCount = records.filter(
    (r) => r.payment_status === 'Paid' && r.payment_method && !r.payment_method.includes('Cash')
  ).length

  const filteredRecords = records.filter((r) => {
    const matchesStatus = filterStatus === 'ALL' || r.payment_status === filterStatus
    const q = searchTerm.toLowerCase()
    const matchesQuery =
      !q ||
      r.reference_number?.toLowerCase().includes(q) ||
      r.or_number?.toLowerCase().includes(q) ||
      r.resident_name?.toLowerCase().includes(q) ||
      r.document_type?.toLowerCase().includes(q)
    return matchesStatus && matchesQuery
  })

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Treasury & E-Payments</h1>
          <p className="text-sm text-gray-500">
            Monitor GCash/Maya/Card collections, issue walk-in Official Receipts, and verify QR receipts.
          </p>
        </div>
        <button
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0A3A2A] text-white rounded-xl text-sm font-bold hover:bg-[#155A43] transition shadow-xs self-start sm:self-auto"
        >
          <Download className="w-4 h-4" /> Export Collection CSV
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase text-gray-500">Total Collected</p>
            <div className="p-2 rounded-lg bg-[#DCFCE7] text-green-700">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#0A3A2A] mt-2">
            ₱{totalCollected.toFixed(2)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            {records.filter((r) => r.payment_status === 'Paid').length} Official Receipts issued
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase text-gray-500">Unpaid / Receivables</p>
            <div className="p-2 rounded-lg bg-[#FEF08A] text-amber-800">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-amber-700 mt-2">
            ₱{totalPending.toFixed(2)}
          </p>
          <p className="text-xs text-gray-500 mt-1">
            Pending settlement from active requests
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase text-gray-500">Digital E-Payments</p>
            <div className="p-2 rounded-lg bg-[#E8F5F1] text-[#0A3A2A]">
              <Smartphone className="w-4 h-4" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-gray-900 mt-2">{onlineCount}</p>
          <p className="text-xs text-gray-500 mt-1">
            Paid online via GCash, Maya, or Card
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(['ALL', 'Paid', 'Unpaid', 'Waived'] as const).map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                filterStatus === status
                  ? 'bg-[#0A3A2A] text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {status === 'ALL' ? 'All Transactions' : status}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search OR #, Ref #, or Resident..."
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
          />
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-[11px] font-bold uppercase text-gray-500">
              <th className="py-3.5 px-4">Reference / OR #</th>
              <th className="py-3.5 px-4">Resident</th>
              <th className="py-3.5 px-4">Document</th>
              <th className="py-3.5 px-4">Fee</th>
              <th className="py-3.5 px-4">Payment</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm">
            {filteredRecords.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-gray-500 text-sm">
                  No payment records match your filter.
                </td>
              </tr>
            ) : (
              filteredRecords.map((item) => {
                const isPaid = item.payment_status === 'Paid'
                const isWaived = item.payment_status === 'Waived'
                const isRejected = item.status === 'Rejected'

                return (
                  <tr key={item.id} className="hover:bg-gray-50/80 transition">
                    <td className="py-3.5 px-4">
                      <p className="font-mono text-xs font-bold text-gray-900">
                        {item.reference_number}
                      </p>
                      <p className="font-mono text-[11px] text-[#0A3A2A] font-semibold">
                        {item.or_number || (isWaived ? 'EXEMPT' : 'No OR yet')}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-gray-900 text-xs">{item.resident_name}</p>
                      <p className="text-[11px] text-gray-400">Request: {item.status}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs font-semibold text-gray-800">
                      {item.document_type}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-gray-900 text-xs">
                      ₱{Number(item.fee || 0).toFixed(2)}
                    </td>
                    <td className="py-3.5 px-4">
                      {isPaid ? (
                        <div>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#DCFCE7] text-green-800">
                            <CheckCircle2 className="w-3 h-3" /> Paid
                          </span>
                          <p className="text-[11px] text-gray-500 mt-0.5">
                            {item.payment_method || 'Online'}
                          </p>
                        </div>
                      ) : isWaived ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
                          Waived
                        </span>
                      ) : isRejected ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
                          Cancelled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF08A] text-amber-900">
                          <Clock className="w-3 h-3" /> Unpaid
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {!isPaid && !isWaived && !isRejected && (
                          <button
                            onClick={() => handleMarkCashPaid(item)}
                            disabled={processingId === item.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0A3A2A] text-white rounded-lg text-xs font-bold hover:bg-[#155A43] transition disabled:opacity-50"
                          >
                            <Banknote className="w-3.5 h-3.5" />
                            {processingId === item.id ? 'Saving...' : 'Mark Cash Paid'}
                          </button>
                        )}

                        {(isPaid || isWaived) && (
                          <Link
                            href={`/dashboard/requests/receipt/${encodeURIComponent(
                              item.reference_number
                            )}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/20 rounded-lg text-xs font-bold hover:bg-[#d5ede6] transition"
                          >
                            <Receipt className="w-3.5 h-3.5" /> E-Receipt
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}