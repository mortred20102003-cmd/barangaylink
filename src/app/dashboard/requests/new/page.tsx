'use client'

import { getSafeUser } from '@/lib/getSafeUser'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import {
  FileText,
  Upload,
  CheckCircle2,
  Clock,
  ArrowLeft,
  X,
  Calendar,
  ShieldCheck,
  ShieldAlert,
  CreditCard,
  Plus,
  Trash2,
  WifiOff,
  Wifi,
  RefreshCw,
} from 'lucide-react'

const DOCUMENT_TYPES = {
  'Barangay Clearance': {
    fee: 50,
    processingDays: 2,
    requirements: ['Valid ID', 'Verified Account'],
    description: 'For employment, business, or general purposes.',
  },
  'Certificate of Residency': {
    fee: 30,
    processingDays: 1,
    requirements: ['Valid ID', 'Verified Account'],
    description: 'Proof that you reside in this barangay.',
  },
  'Certificate of Indigency': {
    fee: 0,
    processingDays: 1,
    requirements: ['Valid ID', 'Verified Account'],
    description: 'For medical, educational, or financial assistance.',
  },
  'Business Permit': {
    fee: 500,
    processingDays: 5,
    requirements: ['Valid ID', 'DTI Registration', 'Lease Contract'],
    description: 'For operating a business within the barangay.',
  },
}

type CartItem = {
  id: string
  documentType: string
  purpose: string
}

type OfflineQueuedRequest = {
  user_id: string
  document_type: string
  purpose: string
  status: string
  fee: number
  payment_status: string
  date_requested: string
  reference_number: string
  notify_method: string
  attachment_name: string | null
  attachment_url?: string | null
}

const OFFLINE_QUEUE_KEY = 'lamionlink_offline_requests_v1'

export default function NewRequestPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [recentRequests, setRecentRequests] = useState<any[]>([])
  const [userId, setUserId] = useState<string | null>(null)
  const [verificationStatus, setVerificationStatus] = useState<string | null>(null)

  const [isBrowserOnline, setIsBrowserOnline] = useState(true)
  const [simulateOffline, setSimulateOffline] = useState(false)
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedRequest[]>([])
  const [isSyncing, setIsSyncing] = useState(false)

  const isOnline = isBrowserOnline && !simulateOffline
  const isVerified =
    verificationStatus !== null &&
    ['verified', 'approved'].includes(verificationStatus.toLowerCase().trim())

  const [formattedReleaseDate, setFormattedReleaseDate] = useState('Calculating...')
  const [cart, setCart] = useState<CartItem[]>([])

  const [selectedDoc, setSelectedDoc] = useState<string>('Barangay Clearance')
  const [purpose, setPurpose] = useState('')
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null)
  const [attachmentName, setAttachmentName] = useState('')
  const [notifyMethod, setNotifyMethod] = useState('email')
  const [agreed, setAgreed] = useState(false)

  const [showSuccess, setShowSuccess] = useState(false)
  const [savedOfflineMode, setSavedOfflineMode] = useState(false)
  const [generatedRefNos, setGeneratedRefNos] = useState<string[]>([])

  const loadOfflineQueue = useCallback(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY)
      const parsed = raw ? JSON.parse(raw) : []
      setOfflineQueue(Array.isArray(parsed) ? parsed : [])
    } catch {
      setOfflineQueue([])
    }
  }, [])

  const saveOfflineQueue = (items: OfflineQueuedRequest[]) => {
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(items))
    setOfflineQueue(items)
  }

  const fetchRecentRequests = useCallback(async (uid: string) => {
    try {
      const cached = localStorage.getItem(`lamion_requests_cache_${uid}`)
      if (cached) {
        setRecentRequests(JSON.parse(cached).slice(0, 5))
      }
    } catch {}

    if (typeof navigator !== 'undefined' && !navigator.onLine) return

    try {
      const { data } = await supabase
        .from('document_requests')
        .select('*')
        .eq('user_id', uid)
        .order('date_requested', { ascending: false })
        .limit(5)

      if (data) setRecentRequests(data)
    } catch {
      // Keep cached recent requests when offline
    }
  }, [])

  const syncOfflineRequests = useCallback(async () => {
    if (!isOnline || isSyncing || !isVerified) return
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY)
    const pending: OfflineQueuedRequest[] = raw ? JSON.parse(raw) : []
    if (pending.length === 0) return

    setIsSyncing(true)
    try {
      const { error } = await supabase.from('document_requests').insert(pending)

      if (!error) {
        localStorage.removeItem(OFFLINE_QUEUE_KEY)
        setOfflineQueue([])
        if (userId) await fetchRecentRequests(userId)
      }
    } catch {
      // Keep items in offlineQueue if sync fails
    }
    setIsSyncing(false)
  }, [isOnline, isSyncing, isVerified, userId, fetchRecentRequests])

  useEffect(() => {
    setIsBrowserOnline(typeof navigator !== 'undefined' ? navigator.onLine : true)
    loadOfflineQueue()

    const handleOnline = () => setIsBrowserOnline(true)
    const handleOffline = () => setIsBrowserOnline(false)

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    const init = async () => {
      const { user, isOffline } = await getSafeUser()
      if (!user) {
        setLoading(false)
        return
      }

      setUserId(user.id)

      let cachedProfileObj: any = null
      try {
        const cachedVerified = localStorage.getItem(`lamion_verified_${user.id}`)
        if (cachedVerified === 'true') {
          setVerificationStatus('Verified')
        }

        const cachedProfileRaw = localStorage.getItem(`lamion_profile_cache_${user.id}`)
        if (cachedProfileRaw) {
          cachedProfileObj = JSON.parse(cachedProfileRaw)
          if (cachedProfileObj.profile?.verification_status) {
            setVerificationStatus(cachedProfileObj.profile.verification_status)
          }
        }
      } catch {}

      await fetchRecentRequests(user.id)

      if (isOffline) {
        setVerificationStatus((prev) => prev || 'Pending')
        setLoading(false)
        return
      }

      try {
        const { data } = await supabase
          .from('profiles')
          .select('verification_status')
          .eq('id', user.id)
          .maybeSingle()

        const resolvedStatus = data?.verification_status || 'Pending'
        setVerificationStatus(resolvedStatus)

        const verifiedBool = ['verified', 'approved'].includes(
          resolvedStatus.toLowerCase().trim()
        )
        localStorage.setItem(`lamion_verified_${user.id}`, String(verifiedBool))

        if (cachedProfileObj?.profile) {
          cachedProfileObj.profile.verification_status = resolvedStatus
          localStorage.setItem(
            `lamion_profile_cache_${user.id}`,
            JSON.stringify(cachedProfileObj)
          )
        }
      } catch {
        setVerificationStatus((prev) => prev || 'Pending')
      }

      setLoading(false)
    }

    init()

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [fetchRecentRequests, loadOfflineQueue])

  useEffect(() => {
    if (isOnline && isVerified && offlineQueue.length > 0) {
      syncOfflineRequests()
    }
  }, [isOnline, isVerified, offlineQueue.length, syncOfflineRequests])

  const docInfo = DOCUMENT_TYPES[selectedDoc as keyof typeof DOCUMENT_TYPES]

  useEffect(() => {
    const maxDays =
      cart.length > 0
        ? Math.max(
            ...cart.map(
              (item) =>
                DOCUMENT_TYPES[item.documentType as keyof typeof DOCUMENT_TYPES]
                  ?.processingDays || 1
            )
          )
        : docInfo.processingDays

    const expectedDate = new Date()
    expectedDate.setDate(expectedDate.getDate() + maxDays)
    setFormattedReleaseDate(
      expectedDate.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    )
  }, [cart, selectedDoc, docInfo.processingDays])

  const generateRefNo = () => {
    const year = new Date().getFullYear()
    const random = Math.floor(100000 + Math.random() * 900000)
    return `REF-${year}-${random}`
  }

  const handleAddToCart = () => {
    if (!isVerified) {
      alert('Your account must be verified by Barangay Staff before requesting documents.')
      return
    }
    if (!purpose.trim()) {
      alert('Please enter a purpose for this document.')
      return
    }

    if (cart.find((item) => item.documentType === selectedDoc)) {
      alert('You already added this document to your request list.')
      return
    }

    setCart([
      ...cart,
      {
        id: Math.random().toString(36).substring(2, 11),
        documentType: selectedDoc,
        purpose: purpose.trim(),
      },
    ])

    setPurpose('')
  }

  const removeFromCart = (id: string) => {
    setCart(cart.filter((item) => item.id !== id))
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setAttachmentFile(file)
    setAttachmentName(file.name)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!agreed || !userId) return

    if (!isVerified) {
      alert('Account verification by Barangay Lamion staff is required before submitting requests.')
      return
    }

    if (cart.length === 0) {
      alert('Please add at least one document to your request.')
      return
    }

    setSubmitting(true)
    const newRefNos: string[] = []
    let uploadedUrl: string | null = null

    if (isOnline && attachmentFile) {
      try {
        const filePath = `${userId}/${Date.now()}_${attachmentFile.name}`
        const { data: uploadData, error: uploadError } = await supabase.storage
          .from('attachments')
          .upload(filePath, attachmentFile)

        if (!uploadError && uploadData) {
          const { data: publicUrlData } = supabase.storage
            .from('attachments')
            .getPublicUrl(filePath)
          uploadedUrl = publicUrlData?.publicUrl || null
        }
      } catch {
        // Proceed even if attachment upload fails
      }
    }

    const requestsToInsert: OfflineQueuedRequest[] = cart.map((item) => {
      const refNo = generateRefNo()
      newRefNos.push(refNo)
      const docFee =
        DOCUMENT_TYPES[item.documentType as keyof typeof DOCUMENT_TYPES]?.fee ?? 0
      return {
        user_id: userId,
        document_type: item.documentType,
        purpose: item.purpose,
        status: 'Pending',
        fee: docFee,
        payment_status: docFee === 0 ? 'Waived' : 'Unpaid',
        date_requested: new Date().toISOString(),
        reference_number: refNo,
        notify_method: notifyMethod,
        attachment_name: attachmentName || null,
        attachment_url: uploadedUrl,
      }
    })

    if (!isOnline) {
      const updatedQueue = [...offlineQueue, ...requestsToInsert]
      saveOfflineQueue(updatedQueue)
      setGeneratedRefNos(newRefNos)
      setSavedOfflineMode(true)
      setShowSuccess(true)
      setCart([])
      setAttachmentFile(null)
      setAttachmentName('')
      setAgreed(false)
      setSubmitting(false)
      return
    }

    try {
      const { error } = await supabase.from('document_requests').insert(requestsToInsert)

      if (error) {
        alert('Error: ' + error.message)
      } else {
        setGeneratedRefNos(newRefNos)
        setSavedOfflineMode(false)
        setShowSuccess(true)
        setCart([])
        setAttachmentFile(null)
        setAttachmentName('')
        setAgreed(false)
        await fetchRecentRequests(userId)
      }
    } catch {
      const updatedQueue = [...offlineQueue, ...requestsToInsert]
      saveOfflineQueue(updatedQueue)
      setGeneratedRefNos(newRefNos)
      setSavedOfflineMode(true)
      setShowSuccess(true)
      setCart([])
      setAttachmentFile(null)
      setAttachmentName('')
      setAgreed(false)
    }

    setSubmitting(false)
  }

  if (loading) return <div className="p-8 text-center">Loading...</div>

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard/requests"
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-gray-900"
        >
          <ArrowLeft className="w-4 h-4" /> Back to Requests
        </Link>

        {/* PWA Network Mode Demo Switch */}
        {isVerified && (
          <button
            type="button"
            onClick={() => setSimulateOffline((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              isOnline
                ? 'bg-[#E8F5F1] text-[#0A3A2A] border-[#0A3A2A]/20 hover:bg-[#d5ece4]'
                : 'bg-[#FEF08A] text-amber-900 border-amber-300'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {isOnline ? 'Online Mode (Test Offline)' : 'Offline Mode Active (Go Online)'}
          </button>
        )}
      </div>

      {/* BLOCKING VERIFICATION GATE FOR UNVERIFIED RESIDENTS */}
      {!isVerified ? (
        <div className="max-w-2xl mx-auto bg-white border border-amber-200 rounded-2xl p-8 shadow-sm text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <span className="inline-block text-xs font-bold uppercase tracking-wider px-3 py-1 rounded-full bg-amber-100 text-amber-900">
              Status: {verificationStatus || 'Pending Verification'}
            </span>
            <h1 className="text-2xl font-bold text-gray-900 pt-1">
              Account Verification Required
            </h1>
            <p className="text-sm text-gray-600 max-w-lg mx-auto">
              You cannot request official barangay documents until your resident profile and
              Valid ID have been reviewed and verified by Barangay Lamion staff or officials.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/dashboard/profile"
              className="px-5 py-2.5 bg-[#0A3A2A] text-white rounded-xl text-sm font-bold hover:bg-[#155A43] transition"
            >
              Complete Profile &amp; Upload Valid ID
            </Link>
            <Link
              href="/dashboard/requests"
              className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition"
            >
              Back to My Requests
            </Link>
          </div>
        </div>
      ) : (
        <>
          {/* OFFLINE WARNING BANNER */}
          {!isOnline && (
            <div className="bg-[#FEF08A] border border-amber-300 text-amber-950 px-4 py-3.5 rounded-2xl flex items-center gap-3 shadow-sm">
              <WifiOff className="w-5 h-5 text-amber-800 shrink-0" />
              <p className="text-sm font-semibold">
                You are currently offline. Your request will be saved locally and synced later.
              </p>
            </div>
          )}

          <div>
            <h1 className="text-3xl font-bold text-[#0A3A2A]">Request Documents</h1>
            <p className="text-gray-500 mt-1">
              You can request multiple documents in one transaction, even while offline.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* LEFT: FORM BUILDER */}
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6">
                <h2 className="text-lg font-bold text-gray-900 border-b pb-2">
                  1. Select Document &amp; Details
                </h2>

                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">
                    Document Type
                  </label>
                  <select
                    value={selectedDoc}
                    onChange={(e) => setSelectedDoc(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 font-medium focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                  >
                    {Object.keys(DOCUMENT_TYPES).map((doc) => (
                      <option key={doc} value={doc}>
                        {doc}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="bg-[#E8F5F1] p-4 rounded-xl border border-[#0A3A2A]/20">
                  <p className="text-sm text-[#155A43] mb-3">{docInfo.description}</p>
                  <div className="flex gap-4 mb-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0A3A2A]">
                      <CreditCard className="w-4 h-4" /> ₱{docInfo.fee}.00
                    </div>
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0A3A2A]">
                      <Clock className="w-4 h-4" /> {docInfo.processingDays} Day(s)
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {docInfo.requirements.map((req) => (
                      <span
                        key={req}
                        className="text-xs bg-white px-2.5 py-1 rounded-lg border border-green-200 text-green-800 flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" /> {req}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-2">Purpose</label>
                  <textarea
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="e.g. For employment, scholarship, medical assistance..."
                    className="w-full px-4 py-3 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none min-h-[85px]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full flex items-center justify-center gap-2 bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/25 py-2.5 rounded-xl font-bold hover:bg-[#d7eee6] transition-colors"
                >
                  <Plus className="w-4 h-4" /> Add to Request List
                </button>
              </div>

              {/* REVIEW & SAVE REQUEST */}
              <form
                onSubmit={handleSubmit}
                className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-6"
              >
                <h2 className="text-lg font-bold text-gray-900 border-b pb-2 flex justify-between items-center">
                  2. Review Your Request List
                  <span className="bg-gray-100 text-gray-600 text-xs px-2.5 py-1 rounded-full">
                    {cart.length} Item(s)
                  </span>
                </h2>

                {cart.length === 0 ? (
                  <div className="text-center py-6 bg-gray-50 border border-dashed border-gray-300 rounded-xl">
                    <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                    <p className="text-sm text-gray-500">No documents added yet.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {cart.map((item) => (
                      <div
                        key={item.id}
                        className="flex justify-between items-start bg-gray-50 p-3.5 rounded-xl border border-gray-200"
                      >
                        <div>
                          <p className="font-bold text-gray-900 text-sm">{item.documentType}</p>
                          <p className="text-xs text-gray-500 mt-0.5">Purpose: {item.purpose}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          className="text-red-500 hover:text-red-700 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}

                    <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                      <span className="font-bold text-gray-900">Total Fee:</span>
                      <span className="font-bold text-[#0A3A2A] text-lg">
                        ₱
                        {cart.reduce(
                          (total, item) =>
                            total +
                            DOCUMENT_TYPES[item.documentType as keyof typeof DOCUMENT_TYPES].fee,
                          0
                        )}
                        .00
                      </span>
                    </div>
                  </div>
                )}

                {/* Notification & File Upload */}
                <div className="pt-2 space-y-4">
                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">
                      Preferred Notification
                    </label>
                    <div className="flex flex-col sm:flex-row gap-3">
                      {['email', 'sms', 'app'].map((method) => (
                        <label
                          key={method}
                          className={`flex-1 flex items-center gap-3 p-3 border rounded-xl cursor-pointer transition-colors ${
                            notifyMethod === method
                              ? 'border-[#0A3A2A] bg-[#E8F5F1]'
                              : 'border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="notify"
                            value={method}
                            checked={notifyMethod === method}
                            onChange={() => setNotifyMethod(method)}
                            className="w-4 h-4 accent-[#0A3A2A] cursor-pointer"
                          />
                          <span className="text-sm font-semibold text-gray-900 capitalize">
                            {method === 'app' ? 'In-App' : method}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-900 mb-2">
                      Supporting Document (Optional)
                    </label>
                    {attachmentName ? (
                      <div className="flex items-center justify-between bg-green-50 border border-green-200 p-3 rounded-xl text-sm">
                        <span className="text-green-800 font-medium flex items-center gap-2 truncate">
                          <FileText className="w-4 h-4 shrink-0" />
                          {attachmentName}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setAttachmentFile(null)
                            setAttachmentName('')
                          }}
                          className="text-gray-500 hover:text-red-500"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <label className="border border-dashed border-gray-300 rounded-xl p-4 text-center hover:bg-gray-50 cursor-pointer flex items-center justify-center gap-2 text-sm text-gray-600">
                        <Upload className="w-4 h-4" /> Click to upload PDF or Image
                        <input
                          type="file"
                          accept=".pdf,image/*"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Expected Release & Certification */}
                <div className="bg-blue-50 p-3.5 rounded-xl border border-blue-100 flex items-start gap-3">
                  <Calendar className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-blue-700 uppercase">Expected Release</p>
                    <p className="text-sm font-bold text-gray-900">{formattedReleaseDate}</p>
                    <p className="text-[11px] text-gray-500">
                      Based on the longest processing time in your list.
                    </p>
                  </div>
                </div>

                <div
                  className={`p-4 rounded-xl border ${
                    agreed ? 'bg-green-50 border-green-200' : 'bg-orange-50 border-orange-200'
                  }`}
                >
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-1 w-5 h-5 accent-[#0A3A2A]"
                    />
                    <div>
                      <p className="text-sm font-bold text-gray-900">Certification</p>
                      <p className="text-xs text-gray-600 mt-0.5">
                        I certify that the information provided is true and correct.
                      </p>
                    </div>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={!agreed || submitting || cart.length === 0}
                  className="w-full bg-[#0A3A2A] text-white py-3.5 rounded-xl font-bold hover:bg-[#155A43] transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <ShieldCheck className="w-5 h-5" />
                  {submitting
                    ? 'Saving...'
                    : isOnline
                    ? `Save & Submit ${cart.length} Request(s)`
                    : `Save ${cart.length} Request(s) Locally`}
                </button>
              </form>
            </div>

            {/* RIGHT: CIRCULAR SYNC STATUS + RECENT REQUESTS */}
            <div className="space-y-6">
              {/* CIRCULAR SYNC PROGRESS INDICATOR */}
              <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm text-center space-y-4">
                <h2 className="text-sm font-bold text-gray-500 uppercase tracking-wider">
                  PWA Sync Status
                </h2>

                <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
                  <svg className="w-28 h-28 -rotate-90" viewBox="0 0 100 100">
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      stroke="#E5E7EB"
                      strokeWidth="8"
                      fill="none"
                    />
                    <circle
                      cx="50"
                      cy="50"
                      r="42"
                      stroke={offlineQueue.length > 0 ? '#EAB308' : '#16A34A'}
                      strokeWidth="8"
                      strokeDasharray="264"
                      strokeDashoffset={offlineQueue.length > 0 ? '90' : '0'}
                      strokeLinecap="round"
                      fill="none"
                      className="transition-all duration-500"
                    />
                  </svg>
                  <div className="absolute inset-0 flex items-center justify-center">
                    {isSyncing ? (
                      <RefreshCw className="w-10 h-10 text-[#0A3A2A] animate-spin" />
                    ) : offlineQueue.length > 0 ? (
                      <span className="text-xl font-extrabold text-amber-600">
                        {offlineQueue.length}
                      </span>
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#DCFCE7] flex items-center justify-center">
                        <CheckCircle2 className="w-7 h-7 text-green-600" />
                      </div>
                    )}
                  </div>
                </div>

                {offlineQueue.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-sm font-bold text-gray-900">
                      {offlineQueue.length} request(s) queued offline
                    </p>
                    <p className="text-xs text-gray-500">
                      {isOnline
                        ? 'Ready to sync with the barangay server.'
                        : 'Will upload automatically once your connection returns.'}
                    </p>
                    {isOnline && (
                      <button
                        type="button"
                        onClick={syncOfflineRequests}
                        disabled={isSyncing}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A3A2A] text-white text-xs font-bold hover:bg-[#155A43]"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                        Sync Now
                      </button>
                    )}
                  </div>
                ) : (
                  <div>
                    <p className="text-sm font-bold text-[#0A3A2A]">All caught up!</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Your data is up to date with the server.
                    </p>
                  </div>
                )}
              </div>

              {/* RECENT REQUESTS */}
              <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
                <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <FileText className="w-5 h-5 text-[#0A3A2A]" /> Recent Requests
                </h2>
                {recentRequests.length === 0 ? (
                  <p className="text-sm text-gray-500">No requests yet.</p>
                ) : (
                  <div className="space-y-3">
                    {recentRequests.map((req) => (
                      <div key={req.id} className="p-3 border border-gray-100 rounded-xl">
                        <div className="flex justify-between items-start mb-1">
                          <p className="text-sm font-bold text-gray-900">{req.document_type}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              req.status === 'Approved' ||
                              req.status === 'Ready for Pickup' ||
                              req.status === 'Released'
                                ? 'bg-[#DCFCE7] text-green-800'
                                : req.status === 'Pending'
                                ? 'bg-[#FEF08A] text-amber-900'
                                : 'bg-[#FEE2E2] text-red-800'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <p className="text-xs text-gray-500">
                          {new Date(req.date_requested).toLocaleDateString()}
                          {req.reference_number && ` • ${req.reference_number}`}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Success Modal */}
      {showSuccess && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-8 rounded-2xl w-full max-w-md text-center relative shadow-xl">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${
                savedOfflineMode ? 'bg-[#FEF08A]' : 'bg-[#DCFCE7]'
              }`}
            >
              {savedOfflineMode ? (
                <WifiOff className="w-9 h-9 text-amber-700" />
              ) : (
                <CheckCircle2 className="w-10 h-10 text-green-600" />
              )}
            </div>
            <h2 className="text-2xl font-bold text-gray-900 mb-2">
              {savedOfflineMode ? 'Saved Locally!' : 'Requests Submitted!'}
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              {savedOfflineMode
                ? `Your ${generatedRefNos.length} request(s) are queued locally and will sync automatically when you are back online.`
                : `Your ${generatedRefNos.length} request(s) have been received.`}
            </p>

            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mb-6 max-h-40 overflow-y-auto space-y-2 text-left">
              <p className="text-xs font-bold text-gray-500 uppercase mb-1">Reference Numbers</p>
              {generatedRefNos.map((ref, idx) => (
                <p
                  key={idx}
                  className="text-sm font-mono font-bold text-[#0A3A2A] bg-white p-2 rounded-lg border border-gray-200"
                >
                  {ref}
                </p>
              ))}
            </div>

            <button
              onClick={() => {
                setShowSuccess(false)
                if (!savedOfflineMode) router.push('/dashboard/requests')
              }}
              className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-xl font-semibold hover:bg-[#155A43]"
            >
              {savedOfflineMode ? 'Done' : 'View My Requests'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}