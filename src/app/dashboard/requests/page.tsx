'use client'

import { getSafeUser } from '@/lib/getSafeUser'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import PaymentModal from '@/components/PaymentModal'
import DocumentTimeline from '@/components/DocumentTimeline'
import {
  Plus,
  CreditCard,
  Receipt,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from 'lucide-react'

interface RequestItem {
  id: string
  reference_number: string
  document_type: string
  purpose?: string
  status: string
  fee?: number | null
  payment_status?: string
  payment_method?: string
  or_number?: string
  remarks?: string
  rejection_reason?: string
  created_at?: string
  updated_at?: string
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

const getRequestFee = (req: RequestItem): number => {
  const mappedFee = FEE_MAP[req.document_type]
  const dbFee = req.fee !== null && req.fee !== undefined ? Number(req.fee) : null
  if (dbFee !== null && dbFee > 0) return dbFee
  if (mappedFee !== undefined) return mappedFee
  return dbFee ?? 50
}

export default function MyRequestsPage() {
  const router = useRouter()
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [loading, setLoading] = useState(true)
  const [isVerified, setIsVerified] = useState<boolean | null>(null)
  const [payingRequests, setPayingRequests] = useState<RequestItem[]>([])

  const fetchRequests = useCallback(async () => {
    const { user, isOffline } = await getSafeUser()
    if (!user) {
      setLoading(false)
      return
    }

    const cachedVerified = localStorage.getItem(`lamion_verified_${user.id}`)
    if (cachedVerified !== null) {
      setIsVerified(cachedVerified === 'true')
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
      const { data: prof } = await supabase
        .from('profiles')
        .select('verification_status')
        .eq('id', user.id)
        .maybeSingle()

      const verified = ['verified', 'approved'].includes(
        (prof?.verification_status || '').toLowerCase().trim()
      )
      setIsVerified(verified)
      localStorage.setItem(`lamion_verified_${user.id}`, String(verified))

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
        localStorage.setItem(`lamion_requests_cache_${user.id}`, JSON.stringify(sorted))
      }
    } catch {
      // Keep cached requests on network error
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    fetchRequests()
  }, [fetchRequests])

  const unpaidPayable = requests.filter((r) => {
    const amount = getRequestFee(r)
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

          {isVerified === false ? (
            <span
              title="Account verification required before requesting documents"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-gray-200 text-gray-500 rounded-xl text-sm font-bold cursor-not-allowed"
            >
              <Plus className="w-4 h-4" /> New Request (Verification Required)
            </span>
          ) : (
            <Link
              href="/dashboard/requests/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0A3A2A] text-white rounded-xl text-sm font-bold hover:bg-[#155A43] transition shadow-xs"
            >
              <Plus className="w-4 h-4" /> New Request
            </Link>
          )}
        </div>
      </div>

      {/* Unverified Resident Notice */}
      {isVerified === false && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 text-xs text-amber-900">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <p className="font-bold text-sm">Account Verification Required</p>
              <p>
                You must complete your resident profile, upload a Valid ID, and be verified by
                Barangay Lamion officials before requesting official documents.
              </p>
            </div>
          </div>
          <Link
            href="/dashboard/profile"
            className="shrink-0 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-xs font-bold hover:bg-[#155A43] transition text-center"
          >
            Complete Profile &amp; Upload ID
          </Link>
        </div>
      )}

      {/* Request Cards */}
      {requests.length === 0 ? (
        <div className="bg-white rounded-2xl border border-gray-200 p-12 text-center space-y-3">
          <p className="text-gray-600 font-medium">No document requests yet.</p>
          {isVerified === false ? (
            <Link
              href="/dashboard/profile"
              className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-xl text-sm font-semibold hover:bg-amber-700"
            >
              Verify Account First
            </Link>
          ) : (
            <Link
              href="/dashboard/requests/new"
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-sm font-semibold hover:bg-[#155A43]"
            >
              <Plus className="w-4 h-4" /> Create Request
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const amount = getRequestFee(req)
            const isPaid = req.payment_status === 'Paid'
            const isFree = amount === 0 || req.payment_status === 'Waived'
            const isRejected = req.status === 'Rejected'
            const canPay = !isPaid && !isFree && !isRejected
            const rawDate = req.created_at || req.date_requested || req.date

            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4"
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

                {/* Document Processing Timeline */}
                <DocumentTimeline
                  status={req.status}
                  dateRequested={rawDate}
                  updatedAt={req.updated_at}
                  remarks={req.remarks || req.rejection_reason}
                />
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
          fee: getRequestFee(r),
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