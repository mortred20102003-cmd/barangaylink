'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  AlertCircle,
  IdCard,
  History,
  CheckCircle2,
  Upload,
  Lock,
  AlertTriangle,
  ShieldCheck,
  Home,
  ExternalLink,
  WifiOff,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import AvatarUpload from '@/components/AvatarUpload'

export default function ProfilePage() {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [isOffline, setIsOffline] = useState(false)
  const [saving, setSaving] = useState(false)
  const [uploadingId, setUploadingId] = useState(false)
  const [sendingReset, setSendingReset] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [userEmail, setUserEmail] = useState('')
  const [requestHistory, setRequestHistory] = useState<any[]>([])
  const [correctionHistory, setCorrectionHistory] = useState<any[]>([])
  const [completionPercent, setCompletionPercent] = useState(0)

  const [isCorrectionModalOpen, setIsCorrectionModalOpen] = useState(false)
  const [correctionField, setCorrectionField] = useState('fullname')
  const [correctionValue, setCorrectionValue] = useState('')
  const [correctionReason, setCorrectionReason] = useState('')
  const [submittingCorrection, setSubmittingCorrection] = useState(false)

  const [profile, setProfile] = useState({
    fullname: '',
    birthday: '',
    address: '',
    contact: '',
    civil_status: '',
    occupation: '',
    emergency_contact_name: '',
    emergency_contact_number: '',
    emergency_contact_relationship: '',
    valid_id_uploaded: false,
    id_url: '',
    household_id: 'HH-2026-045',
    household_head: '',
    household_members: 1,
    verification_status: 'Pending',
    verification_notes: '',
    verified_at: '',
    verified_by_name: '',
  })

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 3500)
  }

  const calculateCompleteness = useCallback((p: typeof profile) => {
    const fields = [
      p.fullname,
      p.birthday,
      p.address,
      p.contact,
      p.civil_status,
      p.occupation,
      p.emergency_contact_name,
      p.emergency_contact_number,
      p.valid_id_uploaded,
    ]
    const filledFields = fields.filter((f) => f !== null && f !== '' && f !== false).length
    setCompletionPercent(Math.round((filledFields / fields.length) * 100))
  }, [])

  useEffect(() => {
    const handleOnline = () => setIsOffline(false)
    const handleOffline = () => setIsOffline(true)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  useEffect(() => {
    const fetchData = async () => {
      const offlineNow = typeof navigator !== 'undefined' ? !navigator.onLine : false
      setIsOffline(offlineNow)

      // Read persisted session first so offline reloads keep the profile accessible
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
        setLoading(false)
        return
      }

      setUserId(activeUser.id)
      setUserEmail(activeUser.email || '')

      // Load cached profile snapshot immediately
      try {
        const cachedRaw = localStorage.getItem(`lamion_profile_cache_${activeUser.id}`)
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          if (cached.profile) {
            setProfile(cached.profile)
            calculateCompleteness(cached.profile)
          }
          if (cached.avatarUrl !== undefined) setAvatarUrl(cached.avatarUrl)
          if (cached.requestHistory) setRequestHistory(cached.requestHistory)
          if (cached.correctionHistory) setCorrectionHistory(cached.correctionHistory)
        }
      } catch {
        // Ignore corrupt cache
      }

      if (offlineNow) {
        setLoading(false)
        return
      }

      try {
        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', activeUser.id)
          .single()

        let loadedProfile = profile
        let currentAvatar: string | null = null

        if (data) {
          currentAvatar = data.avatar_url || null
          setAvatarUrl(currentAvatar)
          if (currentAvatar) {
            localStorage.setItem(`avatar_${activeUser.id}`, currentAvatar)
          }

          let adminName = ''
          if (data.verified_by) {
            const { data: adminData } = await supabase
              .from('profiles')
              .select('fullname, email')
              .eq('id', data.verified_by)
              .single()

            if (adminData) {
              adminName = adminData.fullname || adminData.email || 'Barangay Staff'
            }
          }

          loadedProfile = {
            fullname: data.fullname || data.full_name || '',
            birthday: data.birthday || '',
            address: data.address || '',
            contact: data.contact || '',
            civil_status: data.civil_status || '',
            occupation: data.occupation || '',
            emergency_contact_name: data.emergency_contact_name || '',
            emergency_contact_number: data.emergency_contact_number || '',
            emergency_contact_relationship: data.emergency_contact_relationship || '',
            valid_id_uploaded: Boolean(data.valid_id_uploaded || data.id_url),
            id_url: data.id_url || '',
            household_id:
              data.household_id || `HH-2026-${activeUser.id.slice(0, 3).toUpperCase()}`,
            household_head: data.household_head || '',
            household_members: data.household_members || 1,
            verification_status: data.verification_status || 'Pending',
            verification_notes: data.verification_notes || '',
            verified_at: data.verified_at || '',
            verified_by_name: adminName,
          }

          setProfile(loadedProfile)
          calculateCompleteness(loadedProfile)
        }

        const [{ data: requests }, { data: corrections }] = await Promise.all([
          supabase
            .from('document_requests')
            .select('*')
            .eq('user_id', activeUser.id)
            .order('date_requested', { ascending: false })
            .limit(5),
          supabase
            .from('correction_requests')
            .select('*')
            .eq('user_id', activeUser.id)
            .order('created_at', { ascending: false })
            .limit(3),
        ])

        if (requests) setRequestHistory(requests)
        if (corrections) setCorrectionHistory(corrections)

        localStorage.setItem(
          `lamion_profile_cache_${activeUser.id}`,
          JSON.stringify({
            profile: loadedProfile,
            avatarUrl: currentAvatar,
            requestHistory: requests || [],
            correctionHistory: corrections || [],
          })
        )
      } catch {
        setIsOffline(true)
      }

      setLoading(false)
    }
    fetchData()
  }, [calculateCompleteness])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const value =
      e.target.name === 'household_members' ? Number(e.target.value) || 1 : e.target.value
    setProfile((prev) => ({ ...prev, [e.target.name]: value }))
  }

  const isVerified = profile.verification_status?.toLowerCase() === 'verified'
  const isRejected = profile.verification_status?.toLowerCase() === 'rejected'

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) return
    if (isOffline) {
      showToast('error', 'You are offline. Reconnect to save profile updates.')
      return
    }
    setSaving(true)

    const updatePayload: Record<string, any> = {
      address: profile.address,
      contact: profile.contact,
      civil_status: profile.civil_status,
      occupation: profile.occupation,
      emergency_contact_name: profile.emergency_contact_name,
      emergency_contact_number: profile.emergency_contact_number,
      emergency_contact_relationship: profile.emergency_contact_relationship,
      household_head: profile.household_head,
      household_members: profile.household_members,
    }

    // Allow editing legal name & birthday while not yet Verified
    if (!isVerified) {
      updatePayload.fullname = profile.fullname
      updatePayload.birthday = profile.birthday || null
    }

    const { error } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', userId)

    if (error) {
      showToast('error', 'Error updating profile: ' + error.message)
    } else {
      calculateCompleteness(profile)
      try {
        const cachedRaw = localStorage.getItem(`lamion_profile_cache_${userId}`)
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          cached.profile = profile
          localStorage.setItem(`lamion_profile_cache_${userId}`, JSON.stringify(cached))
        }
      } catch {}
      showToast('success', 'Profile information saved successfully.')
    }
    setSaving(false)
  }

  const handleUploadValidId = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !userId) return
    if (isOffline) {
      showToast('error', 'You are offline. Reconnect to upload a Valid ID.')
      return
    }

    setUploadingId(true)
    const fileExt = file.name.split('.').pop() || 'png'
    const filePath = `${userId}/valid-id-${Date.now()}.${fileExt}`

    let publicUrl = ''

    const { error: uploadError } = await supabase.storage
      .from('valid-ids')
      .upload(filePath, file, { upsert: true })

    if (!uploadError) {
      const { data: urlData } = supabase.storage.from('valid-ids').getPublicUrl(filePath)
      publicUrl = urlData?.publicUrl || ''
    } else {
      publicUrl = URL.createObjectURL(file)
    }

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        valid_id_uploaded: true,
        verification_status: 'Pending',
        ...(publicUrl.startsWith('http') ? { id_url: publicUrl } : {}),
      })
      .eq('id', userId)

    if (updateError) {
      showToast('error', 'Error saving ID status: ' + updateError.message)
    } else {
      const updated = {
        ...profile,
        valid_id_uploaded: true,
        id_url: publicUrl,
        verification_status: 'Pending',
      }
      setProfile(updated)
      calculateCompleteness(updated)
      try {
        const cachedRaw = localStorage.getItem(`lamion_profile_cache_${userId}`)
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          cached.profile = updated
          localStorage.setItem(`lamion_profile_cache_${userId}`, JSON.stringify(cached))
        }
      } catch {}
      showToast('success', 'Valid ID uploaded! Your account is back in the verification queue.')
    }

    setUploadingId(false)
  }

  const handlePasswordReset = async () => {
    if (!userEmail || isOffline) return
    setSendingReset(true)
    const { error } = await supabase.auth.resetPasswordForEmail(userEmail, {
      redirectTo: `${window.location.origin}/login`,
    })
    if (error) {
      showToast('error', error.message)
    } else {
      showToast('success', `Password reset link sent to ${userEmail}.`)
    }
    setSendingReset(false)
  }

  const submitCorrection = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId || isOffline) return
    setSubmittingCorrection(true)

    const { data, error } = await supabase
      .from('correction_requests')
      .insert([
        {
          user_id: userId,
          field_name: correctionField,
          requested_value: correctionValue,
          reason: correctionReason,
          status: 'Pending',
        },
      ])
      .select()

    if (error) {
      showToast('error', 'Error submitting request: ' + error.message)
    } else {
      showToast('success', 'Correction request submitted to Barangay Staff.')
      if (data) {
        setCorrectionHistory((prev) => [data[0], ...prev])
      }
      setIsCorrectionModalOpen(false)
      setCorrectionValue('')
      setCorrectionReason('')
    }
    setSubmittingCorrection(false)
  }

  if (loading) return <div className="p-8 text-center text-gray-500">Loading profile...</div>

  const residentId = userId
    ? `RES-2026-${userId.replace(/-/g, '').slice(0, 4).toUpperCase()}`
    : 'RES-2026-001'

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20">
      {/* Offline Banner */}
      {isOffline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 flex items-center gap-2.5 text-xs">
          <WifiOff className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Offline Mode:</strong> Viewing cached profile records. Editing or uploading
            requires an internet connection.
          </span>
        </div>
      )}

      {/* Rejected Account Re-Verification Banner */}
      {isRejected && (
        <div className="bg-red-50 border border-red-200 text-red-900 rounded-2xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm">
            <p className="font-bold text-red-800">Account Verification Rejected</p>
            <p className="text-xs text-red-700">
              {profile.verification_notes
                ? `Staff Note: "${profile.verification_notes}"`
                : 'Your previous Valid ID could not be verified (blurry photo, expired ID, or mismatched details).'}
            </p>
            <p className="text-xs font-semibold text-red-800 pt-0.5">
              Please verify your Full Name and Date of Birth below, then upload a clear Valid ID on
              the right to resubmit for verification.
            </p>
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed top-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium ${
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

      {/* Profile Completion Indicator */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
        <div className="flex justify-between items-end mb-2">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Profile Completeness</h2>
            <p className="text-sm text-gray-500">
              Complete your profile to avoid delays in document requests.
            </p>
          </div>
          <span className="text-2xl font-bold text-[#0A3A2A]">{completionPercent}%</span>
        </div>
        <div className="w-full bg-gray-100 rounded-full h-3 mb-2">
          <div
            className={`h-3 rounded-full transition-all duration-500 ${
              completionPercent === 100 ? 'bg-green-500' : 'bg-[#0A3A2A]'
            }`}
            style={{ width: `${completionPercent}%` }}
          ></div>
        </div>
        {completionPercent < 100 && (
          <p className="text-xs text-orange-600 font-medium mt-1 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Missing some information. Fill in all
            fields and upload a Valid ID to reach 100%.
          </p>
        )}
      </div>

      <form onSubmit={handleUpdate} className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* LEFT COLUMN */}
        <div className="md:col-span-2 space-y-6">
          {/* Resident Information Card */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Resident Information</h2>
                <p className="text-sm text-gray-500">
                  ID: <span className="font-mono font-semibold text-gray-700">{residentId}</span> •
                  Status:
                  {profile.verification_status === 'Verified' && (
                    <span className="text-green-600 font-semibold ml-1">Verified Resident</span>
                  )}
                  {profile.verification_status === 'Pending' && (
                    <span className="text-yellow-600 font-semibold ml-1">Pending Verification</span>
                  )}
                  {profile.verification_status === 'Rejected' && (
                    <span className="text-red-600 font-semibold ml-1">Verification Failed</span>
                  )}
                </p>
              </div>
            </div>

            {/* Profile Picture Upload */}
            {userId && (
              <div className="pb-2">
                <AvatarUpload
                  userId={userId}
                  currentAvatarUrl={avatarUrl}
                  fallbackInitial={(profile.fullname || userEmail || 'R').charAt(0).toUpperCase()}
                  onUploaded={(newUrl) => {
                    setAvatarUrl(newUrl)
                    if (newUrl) {
                      localStorage.setItem(`avatar_${userId}`, newUrl)
                    } else {
                      localStorage.removeItem(`avatar_${userId}`)
                    }
                  }}
                />
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1">
                  {isVerified && <Lock className="w-3 h-3 text-gray-400" />} Full Name
                </label>
                <input
                  type="text"
                  name="fullname"
                  value={profile.fullname}
                  onChange={handleChange}
                  disabled={isVerified}
                  placeholder="Enter your full legal name"
                  className={`w-full px-3 py-2 border rounded-xl ${
                    isVerified
                      ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed'
                      : 'border-gray-300 text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none'
                  }`}
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1 flex items-center gap-1">
                  {isVerified && <Lock className="w-3 h-3 text-gray-400" />} Date of Birth
                </label>
                <input
                  type={isVerified ? 'text' : 'date'}
                  name="birthday"
                  value={profile.birthday}
                  onChange={handleChange}
                  disabled={isVerified}
                  className={`w-full px-3 py-2 border rounded-xl ${
                    isVerified
                      ? 'bg-gray-100 border-gray-200 text-gray-500 cursor-not-allowed'
                      : 'border-gray-300 text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none'
                  }`}
                />
              </div>
            </div>

            {isVerified && (
              <div className="bg-orange-50 p-3 rounded-xl text-xs text-orange-700 flex flex-wrap justify-between items-center gap-2">
                <span>Need to update your legal name or birth date?</span>
                <button
                  type="button"
                  disabled={isOffline}
                  onClick={() => setIsCorrectionModalOpen(true)}
                  className="font-bold underline hover:text-orange-900 disabled:opacity-50"
                >
                  Submit Correction Request
                </button>
              </div>
            )}

            {correctionHistory.length > 0 && (
              <div className="bg-gray-50 p-3 rounded-xl border border-gray-200 space-y-1.5">
                <p className="text-[11px] font-bold text-gray-500 uppercase">
                  Recent Correction Requests
                </p>
                {correctionHistory.map((c) => (
                  <div
                    key={c.id}
                    className="flex justify-between items-center text-xs text-gray-700"
                  >
                    <span>
                      <strong className="capitalize">
                        {c.field_name === 'fullname' ? 'Full Name' : 'Date of Birth'}:
                      </strong>{' '}
                      {c.requested_value}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        c.status === 'Approved'
                          ? 'bg-green-100 text-green-700'
                          : c.status === 'Rejected'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-yellow-100 text-yellow-700'
                      }`}
                    >
                      {c.status || 'Pending'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">Address</label>
                <input
                  type="text"
                  name="address"
                  value={profile.address}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Contact Number
                </label>
                <input
                  type="text"
                  name="contact"
                  value={profile.contact}
                  onChange={handleChange}
                  placeholder="09XX XXX XXXX"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Civil Status
                </label>
                <select
                  name="civil_status"
                  value={profile.civil_status}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                >
                  <option value="">Select Status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Widowed">Widowed</option>
                  <option value="Separated">Separated</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Occupation
                </label>
                <input
                  type="text"
                  name="occupation"
                  value={profile.occupation}
                  onChange={handleChange}
                  placeholder="e.g. Student, Teacher, Fisherman"
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Household Information */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
              <Home className="w-5 h-5 text-[#0A3A2A]" /> Household Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Household ID
                </label>
                <input
                  type="text"
                  value={profile.household_id}
                  disabled
                  className="w-full px-3 py-2 bg-gray-100 border border-gray-200 rounded-xl text-gray-500 cursor-not-allowed font-mono"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Head of Household
                </label>
                <input
                  type="text"
                  name="household_head"
                  value={profile.household_head}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Total Members
                </label>
                <input
                  type="number"
                  min={1}
                  name="household_members"
                  value={profile.household_members}
                  onChange={handleChange}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-gray-100 flex justify-end">
              <button
                type="submit"
                disabled={saving || isOffline}
                className="bg-[#0A3A2A] text-white px-6 py-2.5 rounded-xl font-semibold hover:bg-[#155A43] transition-colors disabled:opacity-50"
              >
                {saving ? 'Saving Changes...' : 'Save All Profile Changes'}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          {/* Account Information */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#0A3A2A]" /> Account Info
            </h2>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase">
                  Email Address
                </label>
                <p className="text-sm font-medium text-gray-900 break-all">{userEmail}</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase">
                  Account Status
                </label>
                <span
                  className={`inline-block mt-1 text-xs font-bold px-2.5 py-1 rounded-md border ${
                    profile.verification_status === 'Verified'
                      ? 'bg-[#DCFCE7] text-green-800 border-green-200'
                      : profile.verification_status === 'Rejected'
                      ? 'bg-[#FEE2E2] text-red-800 border-red-200'
                      : 'bg-[#FEF08A] text-amber-900 border-amber-200'
                  }`}
                >
                  {profile.verification_status}
                </span>
              </div>
              <button
                type="button"
                onClick={handlePasswordReset}
                disabled={sendingReset || isOffline}
                className="w-full border border-gray-300 text-gray-700 py-2 rounded-xl text-sm font-semibold hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                {sendingReset ? 'Sending Link...' : 'Change Password'}
              </button>
            </div>
          </div>

          {/* Valid ID */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <IdCard className="w-5 h-5 text-[#0A3A2A]" /> Valid ID
            </h2>
            {profile.valid_id_uploaded && !isRejected ? (
              <div className="bg-[#E8F5F1] border border-green-200 rounded-xl p-4 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-green-600 mx-auto" />
                <p className="text-sm font-bold text-[#0A3A2A]">ID Uploaded</p>
                <p className="text-xs text-[#155A43]">
                  {profile.verification_status === 'Verified'
                    ? 'Your identity is verified.'
                    : 'Submitted for staff verification.'}
                </p>
                <div className="flex items-center justify-center gap-3 pt-1">
                  {profile.id_url && (
                    <a
                      href={profile.id_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-[#0A3A2A] underline"
                    >
                      View ID <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <label className="text-xs font-semibold text-gray-600 hover:text-gray-900 underline cursor-pointer">
                    Replace
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={handleUploadValidId}
                      disabled={isOffline}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <label
                className={`border-2 border-dashed rounded-xl p-6 text-center hover:bg-gray-50 transition-colors cursor-pointer block ${
                  isRejected ? 'border-red-300 bg-red-50/40' : 'border-gray-300'
                }`}
              >
                <Upload
                  className={`w-8 h-8 mx-auto mb-2 ${
                    isRejected ? 'text-red-500' : 'text-gray-400'
                  }`}
                />
                <p className="text-sm font-semibold text-gray-700">
                  {uploadingId
                    ? 'Uploading...'
                    : isRejected
                    ? 'Re-upload Valid ID'
                    : 'Upload Valid ID'}
                </p>
                <p className="text-xs text-gray-500 mt-1">JPG, PNG or PDF</p>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleUploadValidId}
                  disabled={uploadingId || isOffline}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Emergency Contact */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-500" /> Emergency Contact
            </h2>
            <div className="space-y-3">
              <input
                type="text"
                name="emergency_contact_name"
                placeholder="Contact Person"
                value={profile.emergency_contact_name}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              />
              <input
                type="text"
                name="emergency_contact_number"
                placeholder="Contact Number"
                value={profile.emergency_contact_number}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              />
              <input
                type="text"
                name="emergency_contact_relationship"
                placeholder="Relationship (e.g. Spouse)"
                value={profile.emergency_contact_relationship}
                onChange={handleChange}
                className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              />
            </div>
          </div>

          {/* Verification Audit Trail */}
          {profile.verification_status !== 'Pending' && (
            <div
              className={`p-6 rounded-2xl border shadow-sm ${
                profile.verification_status === 'Verified'
                  ? 'bg-[#E8F5F1] border-[#0A3A2A]/20'
                  : 'bg-red-50 border-red-200'
              }`}
            >
              <h2 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <ShieldCheck
                  className={`w-5 h-5 ${
                    profile.verification_status === 'Verified'
                      ? 'text-[#0A3A2A]'
                      : 'text-red-600'
                  }`}
                />
                Verification Audit Trail
              </h2>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Reviewed By</p>
                  <p className="font-medium text-gray-900">
                    {profile.verified_by_name || 'Barangay Staff'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Date Reviewed</p>
                  <p className="font-medium text-gray-900">
                    {profile.verified_at
                      ? new Date(profile.verified_at).toLocaleDateString()
                      : 'N/A'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-gray-500 uppercase">Notes</p>
                  <p className="text-gray-700 italic bg-white/80 p-2.5 rounded-xl border border-gray-200/70 mt-1">
                    "{profile.verification_notes || 'No notes provided.'}"
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Request History */}
      <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm mt-6">
        <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
          <History className="w-5 h-5 text-[#0A3A2A]" /> Recent Transactions
        </h2>
        {requestHistory.length === 0 ? (
          <p className="text-sm text-gray-500">No previous transactions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500 uppercase">
                  <th className="py-3 font-semibold">Reference No</th>
                  <th className="py-3 font-semibold">Document</th>
                  <th className="py-3 font-semibold">Date</th>
                  <th className="py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {requestHistory.map((req) => (
                  <tr key={req.id} className="border-b border-gray-100 last:border-0 text-sm">
                    <td className="py-3 font-mono text-xs font-bold text-gray-700">
                      {req.reference_number || '—'}
                    </td>
                    <td className="py-3 font-medium text-gray-900">{req.document_type}</td>
                    <td className="py-3 text-gray-500">
                      {new Date(req.date_requested).toLocaleDateString()}
                    </td>
                    <td className="py-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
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
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Correction Request Modal */}
      {isCorrectionModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white p-6 rounded-2xl w-full max-w-md relative shadow-xl">
            <button
              onClick={() => setIsCorrectionModalOpen(false)}
              className="absolute top-3 right-3 text-gray-500 hover:text-gray-700 p-1"
            >
              ✕
            </button>
            <h2 className="text-lg font-bold text-[#0A3A2A] mb-4">Submit Correction Request</h2>
            <form onSubmit={submitCorrection} className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Field to Update
                </label>
                <select
                  value={correctionField}
                  onChange={(e) => setCorrectionField(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                >
                  <option value="fullname">Full Name</option>
                  <option value="birthday">Date of Birth</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Requested Value
                </label>
                <input
                  type={correctionField === 'birthday' ? 'date' : 'text'}
                  value={correctionValue}
                  onChange={(e) => setCorrectionValue(e.target.value)}
                  required
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-1">
                  Reason for Change
                </label>
                <textarea
                  value={correctionReason}
                  onChange={(e) => setCorrectionReason(e.target.value)}
                  required
                  rows={3}
                  placeholder="e.g. Typographical error on registration..."
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={submittingCorrection || isOffline}
                className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-xl font-semibold hover:bg-[#155A43] transition-colors disabled:opacity-50"
              >
                {submittingCorrection ? 'Submitting...' : 'Submit Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}