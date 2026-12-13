'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import AvatarUpload from '@/components/AvatarUpload'
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Mail,
  User,
  Phone,
  MapPin,
  Lock,
} from 'lucide-react'

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'Barangay Captain',
  captain: 'Barangay Captain',
  treasurer: 'Barangay Treasurer',
  secretary: 'Barangay Secretary',
  staff: 'Barangay Staff',
  admin: 'Barangay Administrator',
}

const CAPTAIN_TITLE = 'Punong Barangay (Barangay Captain)'

const STAFF_DESIGNATIONS = [
  'Barangay Secretary',
  'Barangay Treasurer',
  'Sangguniang Barangay Member (Kagawad)',
  'SK Chairperson',
  'Barangay Clerk / Administrative Staff',
  'Barangay Tanod (Chief / Member)',
  'Barangay Health Worker (BHW)',
]

const PH_MOBILE_REGEX = /^09\d{9}$/

export default function AdminProfilePage() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [sendingReset, setSendingReset] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [userId, setUserId] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState('staff')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    fullname: '',
    contact: '',
    address: '',
    position_title: '',
  })

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 3500)
  }

  const isDedicatedCaptain =
    role === 'super_admin' ||
    role === 'captain' ||
    email.toLowerCase() === 'mchaeldeleon@gmail.com'

  useEffect(() => {
    const fetchProfile = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        setLoading(false)
        return
      }

      setUserId(user.id)
      setEmail(user.email || '')

      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()

      const normalizedRole =
        user.email?.toLowerCase() === 'mchaeldeleon@gmail.com'
          ? 'super_admin'
          : (data?.role || 'staff').toLowerCase().trim()

      const captainAccount =
        normalizedRole === 'super_admin' ||
        normalizedRole === 'captain' ||
        user.email?.toLowerCase() === 'mchaeldeleon@gmail.com'

      const defaultTitle = captainAccount
        ? CAPTAIN_TITLE
        : STAFF_DESIGNATIONS.includes(data?.occupation)
        ? data.occupation
        : 'Barangay Clerk / Administrative Staff'

      setRole(normalizedRole)
      setAvatarUrl(data?.avatar_url || null)

      if (data) {
        setFormData({
          fullname: data.fullname || data.full_name || '',
          contact: data.contact || data.contact_number || '',
          address: data.address || 'Barangay Lamion, Bongao, Tawi-Tawi',
          position_title: captainAccount
            ? CAPTAIN_TITLE
            : STAFF_DESIGNATIONS.includes(data.occupation)
            ? data.occupation
            : defaultTitle,
        })
      }

      setLoading(false)
    }

    fetchProfile()
  }, [])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) return

    const cleanName = formData.fullname.trim()
    if (cleanName.length < 2 || /[0-9_]/.test(cleanName)) {
      showToast(
        'error',
        'Please enter a valid official name (letters and spaces only, no numbers or underscores).'
      )
      return
    }

    if (formData.contact && !PH_MOBILE_REGEX.test(formData.contact)) {
      showToast(
        'error',
        'Contact Number must be an 11-digit Philippine mobile number starting with 09.'
      )
      return
    }

    const finalDesignation = isDedicatedCaptain ? CAPTAIN_TITLE : formData.position_title

    if (!isDedicatedCaptain && !STAFF_DESIGNATIONS.includes(finalDesignation)) {
      showToast('error', 'Please select a valid Official Designation authorized for your role.')
      return
    }

    setSaving(true)

    const { error } = await supabase
      .from('profiles')
      .update({
        fullname: cleanName,
        contact: formData.contact,
        address: formData.address.trim(),
        occupation: finalDesignation,
      })
      .eq('id', userId)

    if (error) {
      showToast('error', 'Failed to save profile: ' + error.message)
    } else {
      setFormData((prev) => ({ ...prev, position_title: finalDesignation }))
      showToast('success', 'Official profile updated successfully.')
    }

    setSaving(false)
  }

  const handlePasswordReset = async () => {
    if (!email) return
    setSendingReset(true)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      showToast('error', error.message)
    } else {
      showToast('success', `Password reset link sent to ${email}.`)
    }
    setSendingReset(false)
  }

  return (
    <AdminGuard>
      <div className="max-w-4xl mx-auto space-y-6 pb-16">
        {/* Toast */}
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

        <div>
          <h1 className="text-2xl font-bold text-gray-900">Barangay Official Profile</h1>
          <p className="text-sm text-gray-500">
            Manage your official account details, profile photo, and security settings.
          </p>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading official profile...</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Left Column: Avatar & Form */}
            <form
              onSubmit={handleSave}
              className="md:col-span-2 bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-6"
            >
              {/* Profile Picture Section */}
              <div className="pb-5 border-b border-gray-100 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-bold text-gray-900">Profile Picture</h2>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#E8F5F1] text-[#0A3A2A]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {ROLE_LABELS[role] || 'Barangay Staff'}
                  </span>
                </div>

                {userId && (
                  <AvatarUpload
                    userId={userId}
                    currentAvatarUrl={avatarUrl}
                    fallbackInitial={(formData.fullname || email || 'B').charAt(0).toUpperCase()}
                    onUploaded={(newUrl) => setAvatarUrl(newUrl)}
                  />
                )}
              </div>

              {/* Official Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      required
                      value={formData.fullname}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          fullname: e.target.value.replace(/[0-9_]/g, ''),
                        })
                      }
                      placeholder="Hon. / Official Full Name"
                      className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center justify-between text-xs font-bold text-gray-700 uppercase mb-1.5">
                    <span>Official Designation</span>
                    {isDedicatedCaptain && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                        <Lock className="w-2.5 h-2.5" /> Locked in Supabase
                      </span>
                    )}
                  </label>
                  {isDedicatedCaptain ? (
                    <input
                      type="text"
                      readOnly
                      disabled
                      value={CAPTAIN_TITLE}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm font-semibold text-gray-700 bg-gray-100 cursor-not-allowed"
                    />
                  ) : (
                    <select
                      value={formData.position_title}
                      onChange={(e) =>
                        setFormData({ ...formData, position_title: e.target.value })
                      }
                      className="w-full px-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    >
                      {STAFF_DESIGNATIONS.map((title) => (
                        <option key={title} value={title}>
                          {title}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">
                    Contact Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      value={formData.contact}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          contact: e.target.value.replace(/\D/g, '').slice(0, 11),
                        })
                      }
                      placeholder="09171234567"
                      className={`w-full pl-9 pr-3 py-2.5 border rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none ${
                        formData.contact && !PH_MOBILE_REGEX.test(formData.contact)
                          ? 'border-red-400 bg-red-50/40'
                          : 'border-gray-300'
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1.5">
                    Office / Purok Address
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                    <input
                      type="text"
                      value={formData.address}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full pl-9 pr-3 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-[#0A3A2A] text-white px-6 py-2.5 rounded-xl text-sm font-bold hover:bg-[#155A43] transition disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>

            {/* Right Column: Account & Security */}
            <div className="space-y-6">
              <div className="bg-white p-6 rounded-2xl border border-gray-200 shadow-xs space-y-4">
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#0A3A2A]" /> Account Security
                </h2>

                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">Official Email</p>
                  <p className="text-sm font-medium text-gray-900 break-all flex items-center gap-1.5 mt-1">
                    <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    {email}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">System Access</p>
                  <span className="inline-block mt-1 px-2.5 py-1 rounded-lg text-xs font-bold bg-[#DCFCE7] text-green-800">
                    Authorized Personnel
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={sendingReset}
                  className="w-full py-2.5 px-4 border border-gray-300 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 transition disabled:opacity-50"
                >
                  {sendingReset ? 'Sending Link...' : 'Send Password Reset Email'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminGuard>
  )
}