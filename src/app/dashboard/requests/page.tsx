'use client'

import { getSafeUser } from '@/lib/getSafeUser'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import PaymentModal from '@/components/PaymentModal'
import {
  Plus,
  Check,
  CreditCard,
  Receipt,
  CheckCircle2,
  Clock,
  AlertCircle,
} from 'lucide-react'

interface RequestItem {
  id: string
  reference_number: string
  document_type: string
  purpose?: string
  status: string
  fee?: number
  payment_status?: string
  payment_method?: string
  or_number?: string
  remarks?: string
  created_at?: string
  date_requested?: string
  date?: string
}

const FEE_MAP: Record<string, number> = {
  'Barangay Clearance': 50,
  'Certificate of Residency': 30,
  'Certificate of Indigency': 0,
  'Business Permit': 500,
  'Barangay ID': 100,
}

const STEPS = ['Pending', 'Approved', 'Ready for Pickup', 'Released']

export default function MyRequestsPage() {
  const router = useRouter()
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [loading, setLoading] = useState(true)
  const [payingRequests, setPayingRequests] = useState<RequestItem[]>([])

  const fetchRequests = useCallback(async () => {
    const { user, isOffline } = await getSafeUser()
if (!user) {
  setLoading(false)
  return
}

const cached = localStorage.getItem(`lamion_requests_cache_${user.id}`)
if (cached) {
  try {
    setRequests(JSON.parse(cached))
  } catch {}
}

if (isOffline) {
  setLoading(false)
  return
}

try {
  const { data, error } = await supabase
    .from('document_requests')
    .select('*')
    .eq('user_id', user.id)
    .order('date_requested', { ascending: false })

  if (!error && data) {
    setRequests(data)
    localStorage.setItem(`lamion_requests_cache_${user.id}`, JSON.stringify(data))
  }
} catch {
  // Keep cached requests on network error
}
setLoading(false)

    let { data, error } = await supabase
      .from('document_requests')
      .select('*')
      .eq('user_id', user.id)

    if (error || !data || data.length === 0) {
      const fallback = await supabase
        .from('document_requests')
        .select('*')
        .eq('email', user.email || '')
      if (fallback.data && fallback.data.length > 0) {
        data = fallback.data
      }
    }

    if (data) {
      const sorted = [...data].sort((a: any, b: any) => {
        const dateA = new Date(a.created_at || a.date_requested || a.date || 0).getTime()
        const dateB = new Date(b.created_at || b.date_requested || b.date || 0).getTime()
        return dateB - dateA
      })
      setRequests(sorted as RequestItem[])
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const unpaidPayable = requests.filter((r) => {
    const amount = Number(r.fee ?? FEE_MAP[r.document_type] ?? 50)
    return amount > 0 && r.payment_status !== 'Paid' && r.status !== 'Rejected'
  })

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading your requests...</div>
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">My Requests</h1>
          <p className="text-sm text-gray-500">
            Track your document requests, settle fees via GCash/Maya/Card, and view QR e-receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {unpaidPayable.length > 1 && (
            <button
              onClick={() => setPayingRequests(unpaidPayable)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-500 text-white rounded-xl text-sm font-bold hover:bg-amber-600 transition shadow-xs"
            >
              <CreditCard className="w-4 h-4" /> Pay All Unpaid ({unpaidPayable.length})
            </button>
          )}
          <Link
            href="/dashboard/requests/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0A3A2A] text-white rounded-xl text-sm font-bold hover:bg-[#155A43] transition shadow-xs"
          >
            <Plus className="w-4 h-4" /> New Request
          </Link>
        </div>
      </div>

      {/* Request Cards */}
      {requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-3">
          <p className="text-gray-600 font-medium">No document requests yet.</p>
          <Link
            href="/dashboard/requests/new"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-sm font-semibold hover:bg-[#155A43]"
          >
            <Plus className="w-4 h-4" /> Create Request
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const amount = Number(req.fee ?? FEE_MAP[req.document_type] ?? 50)
            const isPaid = req.payment_status === 'Paid'
            const isFree = amount === 0 || req.payment_status === 'Waived'
            const isRejected = req.status === 'Rejected'
            const canPay = !isPaid && !isFree && !isRejected
            const rawDate = req.created_at || req.date_requested || req.date

            const currentStepIdx = STEPS.findIndex(
              (s) => s.toLowerCase() === (req.status || 'Pending').toLowerCase()
            )

            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-5"
              >
                {/* Top Row: Title, Ref, Fee, Status & Payment Button */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-bold text-gray-900 text-base">{req.document_type}</h2>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full uppercase ${
                          req.status === 'Approved' ||
                          req.status === 'Ready for Pickup' ||
                          req.status === 'Released'
                            ? 'bg-blue-100 text-blue-800'
                            : isRejected
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {req.status}
                      </span>

                      {isPaid ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-green-100 text-green-800">
                          <CheckCircle2 className="w-3 h-3" /> PAID ({req.payment_method || 'Online'})
                        </span>
                      ) : isFree ? (
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          FREE / WAIVED
                        </span>
                      ) : !isRejected ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800">
                          <Clock className="w-3 h-3" /> UNPAID • ₱{amount.toFixed(2)}
                        </span>
                      ) : null}
                    </div>

                    <p className="text-xs text-gray-500">
                      Ref:{' '}
                      <span className="font-mono font-semibold text-gray-700">
                        {req.reference_number}
                      </span>{' '}
                      • {rawDate ? new Date(rawDate).toLocaleDateString() : 'Recent'}
                      {req.or_number && (
                        <>
                          {' '}
                          • OR No:{' '}
                          <span className="font-mono font-semibold text-[#0A3A2A]">
                            {req.or_number}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {/* Pay / E-Receipt Actions */}
                  <div className="flex items-center gap-2 shrink-0">
                    {canPay && (
                      <button
                        onClick={() => setPayingRequests([req])}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-xs font-bold hover:bg-[#155A43] transition shadow-xs"
                      >
                        <CreditCard className="w-4 h-4" /> Pay ₱{amount.toFixed(2)}
                      </button>
                    )}

                    {(isPaid || isFree) && (
                      <Link
                        href={`/dashboard/requests/receipt/${encodeURIComponent(
                          req.reference_number
                        )}`}
                        className="inline-flex items-center gap-2 px-3.5 py-2 bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/20 rounded-xl text-xs font-bold hover:bg-[#d5ede6] transition"
                      >
                        <Receipt className="w-4 h-4" /> View QR E-Receipt
                      </Link>
                    )}
                  </div>
                </div>

                {/* Progress Stepper or Rejection Banner */}
                {isRejected ? (
                  <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-2.5 text-red-800">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
                    <div className="text-xs">
                      <p className="font-bold uppercase tracking-wide">Reason for Rejection</p>
                      <p className="mt-0.5 text-red-700">
                        {req.remarks || 'Please review your requirements and submit a new request.'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2">
                    <div className="flex items-center justify-between relative">
                      {STEPS.map((step, idx) => {
                        const completed = currentStepIdx >= idx
                        return (
                          <div key={step} className="flex-1 flex flex-col items-center relative">
                            {idx > 0 && (
                              <div
                                className={`absolute top-3.5 right-1/2 w-full h-0.5 -z-0 ${
                                  currentStepIdx >= idx ? 'bg-[#0A3A2A]' : 'bg-gray-200'
                                }`}
                              />
                            )}
                            <div
                              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold z-10 border-2 ${
                                completed
                                  ? 'bg-[#0A3A2A] border-[#0A3A2A] text-white'
                                  : 'bg-white border-gray-300 text-gray-400'
                              }`}
                            >
                              {completed ? <Check className="w-3.5 h-3.5" /> : idx + 1}
                            </div>
                            <span
                              className={`text-[11px] mt-1.5 font-medium text-center ${
                                completed ? 'text-gray-900 font-semibold' : 'text-gray-400'
                              }`}
                            >
                              {step}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* GCash / Maya / Card Checkout Modal */}
      <PaymentModal
        isOpen={payingRequests.length > 0}
        onClose={() => setPayingRequests([])}
        requests={payingRequests.map((r) => ({
          id: r.id,
          reference_number: r.reference_number,
          document_type: r.document_type,
          fee: r.fee,
        }))}
        onSuccess={(primaryRef, allRefs) => {
          setPayingRequests([])
          router.push(
            `/dashboard/requests/receipt/${encodeURIComponent(
              primaryRef
            )}?refs=${encodeURIComponent(allRefs.join(','))}`
          )
        }}
      />
    </div>
  )
}