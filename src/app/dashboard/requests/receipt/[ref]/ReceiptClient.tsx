'use client'

import { useState, useEffect } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import { getSafeUser } from '@/lib/getSafeUser'
import {
  CheckCircle2,
  Printer,
  ArrowLeft,
  ShieldCheck,
  Clock,
  AlertCircle,
  WifiOff,
} from 'lucide-react'

interface ReceiptRequestItem {
  id: string
  reference_number: string
  document_type: string
  purpose?: string
  fee?: number
  payment_status?: string
  payment_method?: string
  transaction_ref?: string
  or_number?: string
  paid_at?: string
  created_at?: string
}

const FEE_MAP: Record<string, number> = {
  'Barangay Clearance': 50,
  'Certificate of Residency': 30,
  'Certificate of Indigency': 0,
  'Business Permit': 500,
  'Barangay ID': 100,
}

export default function ReceiptClient({ referenceNumber }: { referenceNumber: string }) {
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(true)
  const [items, setItems] = useState<ReceiptRequestItem[]>([])
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isOffline, setIsOffline] = useState(false)
  const [qrFailed, setQrFailed] = useState(false)

  useEffect(() => {
    const offlineNow = typeof navigator !== 'undefined' ? !navigator.onLine : false
    setIsOffline(offlineNow)

    const refsParam = searchParams.get('refs')
    const referenceNumbers = refsParam
      ? refsParam
          .split(',')
          .map((r) => decodeURIComponent(r.trim()))
          .filter(Boolean)
      : [decodeURIComponent(referenceNumber)]

    const cacheKey = `lamion_receipt_${referenceNumbers.join('_')}`

    const checkRoleAndLoadReceipt = async () => {
      // 1. Check cached role & cached receipt first for instant / offline rendering
      const cachedRole = (
        localStorage.getItem('userRole') ||
        localStorage.getItem('user_role') ||
        localStorage.getItem('role') ||
        ''
      ).toLowerCase()

      if (
        cachedRole.includes('captain') ||
        cachedRole.includes('treasurer') ||
        cachedRole.includes('secretary') ||
        cachedRole.includes('staff') ||
        cachedRole.includes('admin')
      ) {
        setIsAdmin(true)
      }

      try {
        const cachedReceipt = localStorage.getItem(cacheKey)
        if (cachedReceipt) {
          const parsed = JSON.parse(cachedReceipt)
          if (Array.isArray(parsed) && parsed.length > 0) {
            setItems(parsed)
          }
        }
      } catch {
        // Ignore corrupt cache
      }

      if (offlineNow) {
        setLoading(false)
        return
      }

      // 2. Verify session safely without throwing offline errors
      const { user } = await getSafeUser()

      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .maybeSingle()

        const role = (profile?.role || cachedRole).toLowerCase()

        if (
          user.email?.toLowerCase() === 'mchaeldeleon@gmail.com' ||
          role.includes('captain') ||
          role.includes('treasurer') ||
          role.includes('secretary') ||
          role.includes('staff') ||
          role.includes('admin')
        ) {
          setIsAdmin(true)
        }
      }

      // 3. Fetch latest receipt records from Supabase
      const { data, error } = await supabase
        .from('document_requests')
        .select('*')
        .in('reference_number', referenceNumbers)

      if (error) {
        if (items.length === 0) setErrorMsg(error.message)
      } else if (!data || data.length === 0) {
        setErrorMsg('No matching document request found for this receipt reference.')
      } else {
        setItems(data as ReceiptRequestItem[])
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data))
        } catch {}
      }

      setLoading(false)
    }

    checkRoleAndLoadReceipt()
  }, [referenceNumber, searchParams])

  const backHref = isAdmin ? '/dashboard/admin/payments' : '/dashboard/requests'
  const backLabel = isAdmin ? 'Back to Payments' : 'Back to My Requests'

  if (loading) {
    return <div className="p-12 text-center text-gray-500">Loading electronic receipt...</div>
  }

  if (errorMsg || items.length === 0) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white p-8 rounded-2xl border border-gray-200 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h1 className="text-lg font-bold text-gray-900">Receipt Unavailable</h1>
        <p className="text-sm text-gray-500">
          {isOffline
            ? 'This receipt has not been cached for offline viewing yet. Please reconnect and open it once.'
            : errorMsg || 'Unable to load receipt details.'}
        </p>
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-sm font-semibold hover:bg-[#155A43]"
        >
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </Link>
      </div>
    )
  }

  const primary = items[0]
  const isPaid =
    items.every((item) => item.payment_status === 'Paid' || item.payment_status === 'Waived') &&
    items.some((item) => item.payment_status === 'Paid')
  const isWaived = items.every((item) => item.payment_status === 'Waived')

  const totalAmount = items.reduce(
    (sum, item) => sum + Number(item.fee ?? FEE_MAP[item.document_type] ?? 50),
    0
  )

  const decodedRef = decodeURIComponent(referenceNumber)
  const verifyUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/verify/${encodeURIComponent(decodedRef)}`
      : `https://barangaylink.vercel.app/verify/${encodeURIComponent(decodedRef)}`

  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
    verifyUrl
  )}`

  return (
    <div className="max-w-xl mx-auto space-y-6 pb-16">
      {isOffline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs print:hidden">
          <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Offline Mode:</strong> Viewing cached E-Receipt copy.
          </span>
        </div>
      )}

      <div className="flex justify-between items-center print:hidden">
        <Link
          href={backHref}
          className="inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" /> {backLabel}
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 bg-[#0A3A2A] text-white rounded-xl text-sm font-semibold hover:bg-[#155A43]"
        >
          <Printer className="w-4 h-4" /> Print E-Receipt
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 shadow-md overflow-hidden">
        <div className="bg-[#0A3A2A] text-white p-6 text-center space-y-2">
          <img
            src="/bongao-logo.png"
            alt="Municipality of Bongao"
            className="w-14 h-14 mx-auto rounded-full bg-white p-1 object-contain"
          />
          <p className="text-xs uppercase tracking-widest text-emerald-200">
            Province of Tawi-Tawi • Municipality of Bongao
          </p>
          <h1 className="text-xl font-bold">Barangay Lamion Official E-Receipt</h1>
        </div>

        <div
          className={`px-6 py-3 flex items-center justify-center gap-2 text-sm font-bold ${
            isPaid || isWaived
              ? 'bg-[#DCFCE7] text-green-800'
              : 'bg-[#FEF08A] text-amber-900'
          }`}
        >
          {isPaid ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> ELECTRONIC PAYMENT CONFIRMED
            </>
          ) : isWaived ? (
            <>
              <CheckCircle2 className="w-4 h-4" /> FEE WAIVED (INDIGENCY)
            </>
          ) : (
            <>
              <Clock className="w-4 h-4" /> PAYMENT PENDING
            </>
          )}
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4 text-sm border-b border-gray-100 pb-4">
            <div>
              <p className="text-xs text-gray-500 uppercase">Official Receipt No.</p>
              <p className="font-mono font-bold text-gray-900">
                {primary?.or_number || (isWaived ? 'EXEMPT' : 'PENDING')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 uppercase">Payment Channel</p>
              <p className="font-bold text-[#0A3A2A] uppercase">
                {primary?.payment_method || (isWaived ? 'Waived' : 'Unpaid')}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500 uppercase">Reference No.</p>
              <p className="font-mono text-xs font-semibold text-gray-800">{decodedRef}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500 uppercase">Transaction Ref</p>
              <p className="font-mono text-xs font-semibold text-gray-800">
                {primary?.transaction_ref || '—'}
              </p>
            </div>
            <div className="col-span-2">
              <p className="text-xs text-gray-500 uppercase">Date Paid</p>
              <p className="font-medium text-gray-800">
                {primary?.paid_at
                  ? new Date(primary.paid_at).toLocaleString()
                  : primary?.created_at
                  ? new Date(primary.created_at).toLocaleString()
                  : new Date().toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold text-gray-500 uppercase">Document Fees</p>
            {items.map((item) => {
              const itemFee = Number(item.fee ?? FEE_MAP[item.document_type] ?? 50)
              return (
                <div
                  key={item.id}
                  className="flex justify-between items-center text-sm bg-gray-50 px-3 py-2.5 rounded-lg"
                >
                  <div>
                    <p className="font-semibold text-gray-900">{item.document_type}</p>
                    <p className="text-xs text-gray-500 font-mono">{item.reference_number}</p>
                  </div>
                  <span className="font-bold text-gray-900">₱{itemFee.toFixed(2)}</span>
                </div>
              )
            })}
          </div>

          <div className="flex justify-between items-center pt-3 border-t border-gray-200">
            <span className="font-bold text-gray-900">
              {isPaid ? 'Total Amount Paid' : 'Total Amount'}
            </span>
            <span className="text-2xl font-extrabold text-[#0A3A2A]">
              ₱{totalAmount.toFixed(2)}
            </span>
          </div>

          <div className="bg-[#E8F5F1] rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4 border border-[#0A3A2A]/15">
            {!qrFailed && !isOffline ? (
              <img
                src={qrCodeUrl}
                alt="E-Receipt QR Code"
                onError={() => setQrFailed(true)}
                className="w-28 h-28 bg-white p-1.5 rounded-lg border border-gray-200 shrink-0"
              />
            ) : (
              <div className="w-28 h-28 bg-white p-2 rounded-lg border border-gray-200 shrink-0 flex flex-col items-center justify-center text-center">
                <ShieldCheck className="w-7 h-7 text-[#0A3A2A] mb-1" />
                <span className="text-[10px] font-mono font-bold text-gray-800 break-all">
                  {decodedRef}
                </span>
              </div>
            )}
            <div className="text-center sm:text-left space-y-1">
              <p className="text-xs font-bold text-[#0A3A2A] uppercase flex items-center justify-center sm:justify-start gap-1">
                <ShieldCheck className="w-4 h-4" /> Scan or Verify E-Receipt
              </p>
              <p className="text-xs text-gray-600">
                Present this QR code or reference number at the Barangay Lamion Treasury or
                Releasing Counter to confirm payment and claim your document.
              </p>
              <p className="text-[11px] font-mono text-[#0A3A2A] break-all">{verifyUrl}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}