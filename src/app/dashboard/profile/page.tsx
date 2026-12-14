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
  Eye,
  EyeOff,
} from 'lucide-react'
import { supabase } from '../../../lib/supabase'
import AvatarUpload from '@/components/AvatarUpload'

const FAMILY_RELATIONSHIPS = [
  'Parent (Mother / Father)',
  'Spouse',
  'Sibling (Brother / Sister)',
  'Child (Son / Daughter)',
  'Grandparent',
  'Aunt / Uncle',
  'Cousin',
  'Legal Guardian',
]

const PH_MOBILE_REGEX = /^09\d{9}$/

export default function ProfilePage() {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [isOffline, setIsOffline] = useState(false)
  const [saving, setSaving] = useState(false)
  const [profileSubmitted, setProfileSubmitted] = useState(false)
  const [showVerifiedProfile, setShowVerifiedProfile] = useState(false)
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

  const [maxBirthDate, setMaxBirthDate] = useState('')
  const minBirthDate = '1900-01-01'

  const [profile, setProfile] = useState({
    fullname: '',
    birthday: '',
    sex: '',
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

  useEffect(() => {
    const today = new Date()
    const maxAllowedDate = new Date(
      today.getFullYear() - 10,
      today.getMonth(),
      today.getDate()
    )
    setMaxBirthDate(maxAllowedDate.toISOString().split('T')[0])
  }, [])

  const isValidBirthDate = (dateStr: string) => {
    if (!dateStr) return true
    const selectedDate = new Date(`${dateStr}T00:00:00`)
    const minAgeCutoff = new Date()
    minAgeCutoff.setHours(23, 59, 59, 999)
    minAgeCutoff.setFullYear(minAgeCutoff.getFullYear() - 10)

    return (
      !Number.isNaN(selectedDate.getTime()) &&
      selectedDate <= minAgeCutoff &&
      dateStr >= minBirthDate
    )
  }

  const isValidPersonName = (name: string) => {
    const trimmed = name.trim()
    return trimmed.length >= 2 && /[a-zA-ZÀ-ÿ]/.test(trimmed) && !/^\d+$/.test(trimmed)
  }

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 4000)
  }

  const calculateCompleteness = useCallback((p: typeof profile) => {
    const fields = [
      p.fullname,
      p.birthday,
      p.sex,
      p.address,
      PH_MOBILE_REGEX.test(p.contact) ? p.contact : '',
      p.civil_status,
      p.occupation,
      isValidPersonName(p.household_head) ? p.household_head : '',
      isValidPersonName(p.emergency_contact_name) ? p.emergency_contact_name : '',
      PH_MOBILE_REGEX.test(p.emergency_contact_number) ? p.emergency_contact_number : '',
      FAMILY_RELATIONSHIPS.includes(p.emergency_contact_relationship)
        ? p.emergency_contact_relationship
        : '',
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

      const savedFlagKey = `lamion_profile_saved_${activeUser.id}`
      const hasSavedFlag = localStorage.getItem(savedFlagKey) === '1'
      setProfileSubmitted(hasSavedFlag)

      try {
        const cachedRaw = localStorage.getItem(`lamion_profile_cache_${activeUser.id}`)
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw)
          if (cached.profile) {
            const normalizedCache = {
              ...cached.profile,
              sex: cached.profile.sex || '',
            }
            setProfile(normalizedCache)
            calculateCompleteness(normalizedCache)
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

          const status = data.verification_status || 'Pending'
          if (status.toLowerCase() === 'verified' || status.toLowerCase() === 'rejected') {
            localStorage.removeItem(savedFlagKey)
            setProfileSubmitted(false)
          }

          loadedProfile = {
            fullname: data.fullname || data.full_name || '',
            birthday: data.birthday || '',
            sex: data.sex || '',
            address: data.address || '',
            contact: data.contact || '',
            civil_status: data.civil_status || '',
            occupation: data.occupation || '',
            emergency_contact_name: data.emergency_contact_name || '',
            emergency_contact_number: data.emergency_contact_number || '',
            emergency_contact_relationship: FAMILY_RELATIONSHIPS.includes(
              data.emergency_contact_relationship
            )
              ? data.emergency_contact_relationship
              : '',
            valid_id_uploaded: Boolean(data.valid_id_uploaded || data.id_url),
            id_url: data.id_url || '',
            household_id:
              data.household_id || `HH-2026-${activeUser.id.slice(0, 3).toUpperCase()}`,
            household_head: data.household_head || '',
            household_members: data.household_members || 1,
            verification_status: status,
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
    const { name, value } = e.target

    if (name === 'household_members') {
      const parsed = Math.max(1, Math.min(30, Number(value) || 1))
      setProfile((prev) => ({ ...prev, household_members: parsed }))
      return
    }

    if (name === 'contact' || name === 'emergency_contact_number') {
      const digitsOnly = value.replace(/\D/g, '').slice(0, 11)
      setProfile((prev) => ({ ...prev, [name]: digitsOnly }))
      return
    }

    if (name === 'household_head' || name === 'emergency_contact_name' || name === 'fullname') {
      const cleanedName = value.replace(/[0-9]/g, '')
      setProfile((prev) => ({ ...prev, [name]: cleanedName }))
      return
    }

    setProfile((prev) => ({ ...prev, [name]: value }))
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

    if (!isVerified && profile.birthday && !isValidBirthDate(profile.birthday)) {
      showToast(
        'error',
        'Invalid date of birth. Resident must be at least 10 years old (no future years).'
      )
      return
    }

    if (profile.contact && !PH_MOBILE_REGEX.test(profile.contact)) {
      showToast(
        'error',
        'Contact Number must be an 11-digit Philippine mobile number starting with 09 (e.g., 09171234567).'
      )
      return
    }

    if (profile.household_head.trim() && !isValidPersonName(profile.household_head)) {
      showToast('error', 'Head of Household must be a valid full name (e.g., Juan Dela Cruz).')
      return
    }

    const hasAnyEmergencyField =
      profile.emergency_contact_name.trim() ||
      profile.emergency_contact_number.trim() ||
      profile.emergency_contact_relationship

    if (hasAnyEmergencyField) {
      if (!isValidPersonName(profile.emergency_contact_name)) {
        showToast('error', 'Please enter the full name of your family member / relative.')
        return
      }
      if (!PH_MOBILE_REGEX.test(profile.emergency_contact_number)) {
        showToast(
          'error',
          'Emergency Contact Number must be an 11-digit Philippine mobile number starting with 09.'
        )
        return
      }
      if (!FAMILY_RELATIONSHIPS.includes(profile.emergency_contact_relationship)) {
        showToast(
          'error',
          'Emergency Contact must be a family member or relative. Please select a valid relationship.'
        )
        return
      }
    }

    setSaving(true)

    const nextStatus = isVerified ? 'Verified' : 'Pending'
    const updatePayload: Record<string, any> = {
      sex: profile.sex || null,
      address: profile.address.trim(),
      contact: profile.contact,
      civil_status: profile.civil_status,
      occupation: profile.occupation.trim(),
      emergency_contact_name: profile.emergency_contact_name.trim(),
      emergency_contact_number: profile.emergency_contact_number,
      emergency_contact_relationship: profile.emergency_contact_relationship,
      household_head: profile.household_head.trim(),
      household_members: profile.household_members,
      verification_status: nextStatus,
    }

    if (!isVerified) {
      updatePayload.fullname = profile.fullname.trim()
      updatePayload.birthday = profile.birthday || null
    }

    const { error } = await supabase
      .from('profiles')
      .update(updatePayload)
      .eq('id', userId)

    if (error) {
      showToast('error', 'Error updating profile: ' + error.message)
    } else {
      const updatedProfile = {
        ...profile,
        ...updatePayload,
        sex: profile.sex || '',
        birthday: updatePayload.birthday ?? profile.birthday,
      }
      setProfile(updatedProfile)
      calculateCompleteness(updatedProfile)

      try {
        const cachedRaw = localStorage.getItem(`lamion_profile_cache_${userId}`)
        const cached = cachedRaw ? JSON.parse(cachedRaw) : {}
        cached.profile = updatedProfile
        localStorage.setItem(`lamion_profile_cache_${userId}`, JSON.stringify(cached))
      } catch {}

      if (!isVerified) {
        localStorage.setItem(`lamion_profile_saved_${userId}`, '1')
        setProfileSubmitted(true)
      }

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
      redirectTo: `${window.location.origin}/reset-password`,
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

    if (correctionField === 'birthday' && !isValidBirthDate(correctionValue)) {
      showToast(
        'error',
        'Invalid date of birth. Resident must be at least 10 years old (no future years).'
      )
      return
    }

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

  if (!isVerified && !isRejected && profileSubmitted) {
    return (
      <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-amber-200 p-8 text-center shadow-sm space-y-4">
        <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-amber-100 text-amber-900">
          Pending Resident
        </span>

        <h1 className="text-xl font-bold text-gray-900">
          {profile.fullname || 'Resident Profile'}
        </h1>

        <p className="text-sm text-gray-600">
          Your profile changes have been saved and are awaiting verification by Barangay Lamion
          staff.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="px-4 py-2 rounded-xl bg-[#0A3A2A] text-white text-sm font-semibold hover:bg-[#155A43] transition-colors"
        >
          Check Verification Status
        </button>
      </div>
    )
  }

  const residentId = userId
    ? `RES-2026-${userId.replace(/-/g, '').slice(0, 4).toUpperCase()}`
    : 'RES-2026-001'

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20">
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

      {isVerified && !showVerifiedProfile ? (
        <div className="max-w-lg mx-auto my-12 bg-white rounded-2xl border border-green-200 p-8 text-center shadow-sm space-y-4">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide bg-[#DCFCE7] text-green-900">
            <ShieldCheck className="w-3.5 h-3.5" /> Verified Resident
          </span>

          <h1 className="text-xl font-bold text-gray-900">
            {profile.fullname || 'Resident Profile'}
          </h1>

          <p className="text-sm text-gray-600">
            Your account is verified. Your profile details are hidden by default for privacy.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setShowVerifiedProfile(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0A3A2A] text-white text-sm font-semibold hover:bg-[#155A43] transition-colors"
            >
              <Eye className="w-4 h-4" /> Check My Profile
            </button>

            <button
              type="button"
              disabled={isOffline}
              onClick={() => setIsCorrectionModalOpen(true)}
              className="px-4 py-2 rounded-xl border border-orange-300 bg-orange-50 text-orange-800 text-sm font-semibold hover:bg-orange-100 transition-colors disabled:opacity-50"
            >
              Request Correction
            </button>
          </div>
        </div>
      ) : (
        <>
          {isVerified && (
            <div className="bg-[#E8F5F1] border border-[#0A3A2A]/20 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0A3A2A]">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Verified Resident Profile — currently visible</span>
              </div>
              <button
                type="button"
                onClick={() => setShowVerifiedProfile(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#0A3A2A]/20 text-xs font-semibold text-[#0A3A2A] hover:bg-gray-50 transition-colors"
              >
                <EyeOff className="w-3.5 h-3.5" /> Hide Profile Info
              </button>
            </div>
          )}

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

          {/* Profile Completion Indicator */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex justify-between items-end mb-2">
              <div>
                <h2 className="text-lg font-bold text-gray-900">Profile Completeness</h2>
                <p className="text-sm text-gray-500">
                  Complete all resident, household, and family emergency contact details to avoid delays.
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
                <AlertTriangle className="w-3.5 h-3.5" /> Complete all fields (including valid 09XXXXXXXXX
                numbers, Household Head name, relative emergency contact, and Valid ID) to reach 100%.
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
                      {!isVerified && (
                        <span className="text-xs font-normal text-gray-400">(Age 10+)</span>
                      )}
                    </label>
                    <input
                      type={isVerified ? 'text' : 'date'}
                      name="birthday"
                      value={profile.birthday}
                      min={isVerified ? undefined : minBirthDate}
                      max={isVerified ? undefined : maxBirthDate || undefined}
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
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Complete Address (Barangay Lamion)
                    </label>
                    <input
                      type="text"
                      name="address"
                      value={profile.address}
                      onChange={handleChange}
                      placeholder="e.g. Purok 5, Lower Katipunan, Lamion"
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Contact Number <span className="text-xs font-normal text-gray-400">(PH 09...)</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      name="contact"
                      value={profile.contact}
                      onChange={handleChange}
                      maxLength={11}
                      placeholder="09171234567"
                      className={`w-full px-3 py-2 border rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none ${
                        profile.contact && !PH_MOBILE_REGEX.test(profile.contact)
                          ? 'border-red-400 bg-red-50/40'
                          : 'border-gray-300'
                      }`}
                    />
                    {profile.contact && !PH_MOBILE_REGEX.test(profile.contact) && (
                      <p className="text-[11px] text-red-600 mt-1">
                        Must be 11 digits starting with 09 (e.g., 09171234567).
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Sex
                    </label>
                    <select
                      name="sex"
                      value={profile.sex ?? ''}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none bg-white"
                    >
                      <option value="">Select Sex</option>
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Prefer not to say">Prefer not to say</option>
                    </select>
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
                  <div className="md:col-span-2">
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
                <div className="mb-4">
                  <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                    <Home className="w-5 h-5 text-[#0A3A2A]" /> Household Information
                  </h2>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Official household registry record for Barangay Lamion census & family grouping.
                  </p>
                </div>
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
                      placeholder="Full name (e.g. Ahmad Nasirin)"
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">
                      Full name of parent, spouse, or primary head
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-1">
                      Total Family Members
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      name="household_members"
                      value={profile.household_members}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">Including yourself (1–30)</p>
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

              {/* Emergency Contact (Family / Relatives Only) */}
              <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
                <h2 className="text-lg font-bold text-gray-900 mb-1 flex items-center gap-2">
                  <AlertCircle className="w-5 h-5 text-red-500" /> Emergency Contact
                </h2>
                <p className="text-xs text-gray-500 mb-4">
                  Must be an immediate family member or relative.
                </p>
                <div className="space-y-3">
                  <div>
                    <input
                      type="text"
                      name="emergency_contact_name"
                      placeholder="Relative's Full Name"
                      value={profile.emergency_contact_name}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="tel"
                      inputMode="numeric"
                      name="emergency_contact_number"
                      placeholder="Mobile No. (09XXXXXXXXX)"
                      maxLength={11}
                      value={profile.emergency_contact_number}
                      onChange={handleChange}
                      className={`w-full px-3 py-2 border rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none ${
                        profile.emergency_contact_number &&
                        !PH_MOBILE_REGEX.test(profile.emergency_contact_number)
                          ? 'border-red-400 bg-red-50/40'
                          : 'border-gray-300'
                      }`}
                    />
                    {profile.emergency_contact_number &&
                      !PH_MOBILE_REGEX.test(profile.emergency_contact_number) && (
                        <p className="text-[11px] text-red-600 mt-1">
                          Must be 11 digits starting with 09.
                        </p>
                      )}
                  </div>
                  <div>
                    <select
                      name="emergency_contact_relationship"
                      value={profile.emergency_contact_relationship}
                      onChange={handleChange}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none bg-white"
                    >
                      <option value="">Select Family Relationship</option>
                      {FAMILY_RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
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
        </>
      )}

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
                  onChange={(e) => {
                    setCorrectionField(e.target.value)
                    setCorrectionValue('')
                  }}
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
                  min={correctionField === 'birthday' ? minBirthDate : undefined}
                  max={correctionField === 'birthday' ? maxBirthDate || undefined : undefined}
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