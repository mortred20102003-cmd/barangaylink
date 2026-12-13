'use client'

import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { getSafeUser } from '@/lib/getSafeUser'
import {
  Home,
  UserPlus,
  Users,
  Copy,
  Check,
  CheckCircle2,
  AlertTriangle,
  MapPin,
  ShieldCheck,
  Trash2,
  X,
  AlertCircle,
  Info,
  Mail,
} from 'lucide-react'

const DEPENDENT_RELATIONSHIPS = [
  'Spouse',
  'Son',
  'Daughter',
  'Mother',
  'Father',
  'Sibling',
  'Grandparent',
  'Relative',
]

const MEMBER_CATEGORIES = [
  'Regular Resident',
  'Student',
  'Senior Citizen',
  'PWD',
  'Solo Parent',
]

function getPurokCode(purok: string): string {
  const clean = (purok || '').toLowerCase().trim()
  if (clean.includes('lower')) return 'LK'
  if (clean.includes('upper')) return 'UK'
  const match = clean.match(/(\d+)/)
  if (match) return `P${match[1]}`
  return 'P1'
}

function getAgeFromBirthday(birthday?: string | null): number | null {
  if (!birthday) return null
  const datePart = String(birthday).slice(0, 10)
  const dob = new Date(`${datePart}T00:00:00`)
  if (Number.isNaN(dob.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const monthDiff = today.getMonth() - dob.getMonth()
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
    age -= 1
  }
  return age
}

export default function MyHouseholdPage() {
  const [loading, setLoading] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [profile, setProfile] = useState<any | null>(null)
  const [members, setMembers] = useState<any[]>([])
  const [copiedCode, setCopiedCode] = useState(false)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [linkingMember, setLinkingMember] = useState<any | null>(null)
  const [linkEmailInput, setLinkEmailInput] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [memberForm, setMemberForm] = useState({
    fullname: '',
    household_relationship: 'Son',
    birthday: '',
    sex: '',
    category: 'Regular Resident',
    email: '',
  })

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 4000)
  }

  const loadHousehold = useCallback(async () => {
    setLoading(true)
    const { user, isOffline } = await getSafeUser()
    if (!user) {
      setLoading(false)
      return
    }
    setCurrentUserId(user.id)

    const cacheKey = `lamion_household_cache_${user.id}`
    const cached = localStorage.getItem(cacheKey)
    if (cached) {
      try {
        const parsed = JSON.parse(cached)
        setProfile(parsed.profile)
        setMembers(parsed.members || [])
      } catch {}
    }

    if (isOffline) {
      setLoading(false)
      return
    }

    const { data: myProfile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    if (!myProfile) {
      setLoading(false)
      return
    }

    let hhCode = (myProfile.household_number || myProfile.household_id || '').trim()
    const isHeadRole =
      !myProfile.household_relationship ||
      myProfile.household_relationship.toLowerCase() === 'head'

    if (
      (!hhCode || hhCode.startsWith('HH-UNASSIGNED') || /^HH-2026-/i.test(hhCode)) &&
      isHeadRole
    ) {
      const purokCode = getPurokCode(myProfile.purok || 'Purok 1')
      const suffix = user.id.slice(0, 3).toUpperCase()
      hhCode = `HH-LAM-${purokCode}-${suffix}`

      await supabase
        .from('profiles')
        .update({
          household_number: hhCode,
          household_id: hhCode,
          household_head: myProfile.household_head || myProfile.fullname,
          household_relationship: 'Head',
        })
        .eq('id', user.id)

      myProfile.household_number = hhCode
      myProfile.household_id = hhCode
      myProfile.household_head = myProfile.household_head || myProfile.fullname
      myProfile.household_relationship = 'Head'
    }

    setProfile(myProfile)

    let roster: any[] = [myProfile]
    if (hhCode) {
      const { data: hhMembers } = await supabase
        .from('profiles')
        .select('*')
        .or(`household_number.eq.${hhCode},household_id.eq.${hhCode}`)
        .order('created_at', { ascending: true })

      if (hhMembers && hhMembers.length > 0) {
        roster = hhMembers
      }
    }

    setMembers(roster)
    localStorage.setItem(cacheKey, JSON.stringify({ profile: myProfile, members: roster }))
    setLoading(false)
  }, [])

  useEffect(() => {
    loadHousehold()
  }, [loadHousehold])

  const householdCode = (profile?.household_number || profile?.household_id || '').trim()
  const isHead =
    !profile?.household_relationship ||
    profile.household_relationship.toLowerCase() === 'head'
  const declaredTotal = Math.max(Number(profile?.household_members) || 1, members.length)
  const isComplete = members.length >= declaredTotal

  const formMemberAge = getAgeFromBirthday(memberForm.birthday)
  const isFormMemberAdult = formMemberAge !== null && formMemberAge >= 18

  const handleCopyCode = () => {
    if (!householdCode) return
    navigator.clipboard.writeText(householdCode)
    setCopiedCode(true)
    setTimeout(() => setCopiedCode(false), 2000)
  }

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!profile || !currentUserId || !householdCode) return

    const cleanName = memberForm.fullname.trim()
    if (!cleanName || /\d/.test(cleanName)) {
      showToast('error', 'Please enter a valid full name (letters only).')
      return
    }

    if (!memberForm.birthday) {
      showToast('error', 'Please select the family member’s date of birth.')
      return
    }

    const todayStr = new Date().toISOString().split('T')[0]
    if (memberForm.birthday > todayStr || memberForm.birthday < '1900-01-01') {
      showToast('error', 'Please enter a valid date of birth.')
      return
    }

    const rawEmail = memberForm.email.trim().toLowerCase()
    if (rawEmail && !isFormMemberAdult) {
      showToast('error', 'Members under 18 cannot have a login email assigned yet.')
      return
    }

    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      showToast('error', 'Please enter a valid email address.')
      return
    }

    const cleanEmail = isFormMemberAdult && rawEmail ? rawEmail : null

    setSaving(true)

    const newMemberId = crypto.randomUUID()
    const headDisplayName = profile.household_head || profile.fullname || 'Household Head'
    const nextDeclaredTotal = Math.max(declaredTotal, members.length + 1)

    const { error } = await supabase.from('profiles').insert({
      id: newMemberId,
      fullname: cleanName,
      email: cleanEmail,
      birthday: memberForm.birthday,
      sex: memberForm.sex || null,
      category: memberForm.category,
      purok: profile.purok || 'Purok 1',
      address: profile.address || 'Barangay Lamion, Bongao, Tawi-Tawi',
      household_number: householdCode,
      household_id: householdCode,
      household_head: headDisplayName,
      household_members: nextDeclaredTotal,
      household_relationship: memberForm.household_relationship,
      household_type: profile.household_type || 'Regular Household',
      verification_status: 'Pending',
      role: 'resident',
      is_dependent: true,
      added_by: currentUserId,
    })

    if (error) {
      showToast('error', 'Unable to add family member: ' + error.message)
      setSaving(false)
      return
    }

    if (nextDeclaredTotal > Number(profile.household_members || 1)) {
      await supabase
        .from('profiles')
        .update({ household_members: nextDeclaredTotal })
        .eq('id', currentUserId)
    }

    setMemberForm({
      fullname: '',
      household_relationship: 'Son',
      birthday: '',
      sex: '',
      category: 'Regular Resident',
      email: '',
    })
    setIsModalOpen(false)
    setSaving(false)
    showToast(
      'success',
      cleanEmail
        ? `${cleanName} added. They can register once on /register with ${cleanEmail} to claim this profile.`
        : `${cleanName} has been added to ${householdCode}.`
    )
    loadHousehold()
  }

  const handleLinkEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!linkingMember) return

    const age = getAgeFromBirthday(linkingMember.birthday || linkingMember.birthdate)
    if (age === null || age < 18) {
      showToast('error', 'Only members aged 18 or older can have a Gmail pre-linked.')
      return
    }

    const cleanEmail = linkEmailInput.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      showToast('error', 'Please enter a valid Gmail address.')
      return
    }

    setSaving(true)
    const { error } = await supabase
      .from('profiles')
      .update({ email: cleanEmail })
      .eq('id', linkingMember.id)

    setSaving(false)
    if (error) {
      showToast('error', 'Could not link email: ' + error.message)
      return
    }

    showToast(
      'success',
      `Linked ${cleanEmail}. ${linkingMember.fullname} can now sign up on /register to set their password.`
    )
    setLinkingMember(null)
    setLinkEmailInput('')
    loadHousehold()
  }

  const handleRemoveDependent = async (member: any) => {
    if (!confirm(`Remove ${member.fullname} from your household roster?`)) return

    const { error } = await supabase.from('profiles').delete().eq('id', member.id)
    if (error) {
      showToast('error', 'Could not remove member: ' + error.message)
    } else {
      showToast('success', `${member.fullname} removed from household.`)
      loadHousehold()
    }
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading your household record...</div>
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-12">
      {/* Toast Notification */}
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Home className="w-6 h-6 text-[#0A3A2A]" /> My Household
          </h1>
          <p className="text-sm text-gray-500 mt-0.5">
            Manage your Barangay Lamion family census roster and register dependents.
          </p>
        </div>

        {isHead && (
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0A3A2A] text-white rounded-xl text-sm font-bold hover:bg-[#155A43] transition shadow-xs"
          >
            <UserPlus className="w-4 h-4" /> Add Family Member
          </button>
        )}
      </div>

      {/* Household Summary Card */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold px-3 py-1 rounded-lg bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/15">
                {householdCode || 'Unassigned'}
              </span>

              {householdCode && (
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-green-600" /> Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy Code
                    </>
                  )}
                </button>
              )}

              {isComplete ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-green-100 text-green-800">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Complete Roster
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
                  <AlertTriangle className="w-3.5 h-3.5" /> {members.length} of {declaredTotal}{' '}
                  Registered
                </span>
              )}
            </div>

            <h2 className="text-lg font-bold text-gray-900 pt-1">
              Head of Household: {profile?.household_head || profile?.fullname}
            </h2>
            <p className="text-xs text-gray-500 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-gray-400" />
              <strong>{profile?.purok || 'Purok 1'}</strong> •{' '}
              {profile?.address || 'Barangay Lamion, Bongao, Tawi-Tawi'}
            </p>
          </div>

          <div className="bg-gray-50 px-4 py-3 rounded-xl border border-gray-200 text-right">
            <p className="text-[11px] font-bold uppercase text-gray-400">Census Count</p>
            <p className="text-xl font-bold text-[#0A3A2A]">
              {members.length} / {declaredTotal}
            </p>
            <p className="text-[11px] text-gray-500">Registered Members</p>
          </div>
        </div>

        <div className="bg-blue-50/70 border border-blue-100 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-blue-900">
          <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
          <p>
            Members under 18 remain managed by the Household Head without a login email. Once a
            member turns <strong>18</strong>, you can pre-link their Gmail so they can register
            once on <strong>/register</strong> to set their own password and claim this profile
            under <strong>{householdCode}</strong>.
          </p>
        </div>
      </div>

      {/* Family Members Roster */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
          <h3 className="font-bold text-gray-900 flex items-center gap-2 text-sm">
            <Users className="w-4 h-4 text-[#0A3A2A]" /> Registered Household Members (
            {members.length})
          </h3>
        </div>

        <div className="divide-y divide-gray-100">
          {members.map((m) => {
            const isVerified = (m.verification_status || '').toLowerCase() === 'verified'
            const rel =
              m.household_relationship || (m.id === currentUserId && isHead ? 'Head' : 'Member')
            const memberDob = m.birthday || m.birthdate
            const memberAge = getAgeFromBirthday(memberDob)
            const isAdult = memberAge !== null && memberAge >= 18
            const canLinkEmail = isHead && m.is_dependent && isAdult
            const canDelete =
              isHead && m.is_dependent && m.added_by === currentUserId && !isVerified

            return (
              <div
                key={m.id}
                className="px-6 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-gray-50/70"
              >
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-full bg-[#E8F5F1] text-[#0A3A2A] font-bold flex items-center justify-center text-sm">
                    {(m.fullname || '?').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-sm text-gray-900">
                        {m.fullname || 'Unnamed Resident'}
                      </p>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-gray-100 text-gray-700">
                        {rel}
                      </span>
                      {m.is_dependent && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                          {m.email ? 'Pre-linked (Awaiting Sign-Up)' : 'Dependent Record'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {m.category || 'Regular Resident'}
                      {m.sex ? ` • ${m.sex}` : ''}
                      {memberDob
                        ? ` • Born ${new Date(memberDob).toLocaleDateString()}${
                            memberAge !== null ? ` (${memberAge} yrs)` : ''
                          }`
                        : ''}
                    </p>
                    {m.email ? (
                      <p className="text-[11px] text-[#0A3A2A] mt-0.5 flex items-center gap-1">
                        <Mail className="w-3 h-3" /> {m.email}
                      </p>
                    ) : m.is_dependent ? (
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {isAdult
                          ? 'Eligible for Gmail login claim (18+)'
                          : 'No login email (locked until age 18)'}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {canLinkEmail && (
                    <button
                      type="button"
                      onClick={() => {
                        setLinkingMember(m)
                        setLinkEmailInput(m.email || '')
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border border-[#0A3A2A]/25 text-[#0A3A2A] bg-[#E8F5F1] hover:bg-[#d5ece4]"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {m.email ? 'Update Gmail' : 'Link Gmail'}
                    </button>
                  )}

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full ${
                      isVerified
                        ? 'bg-green-100 text-green-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {isVerified ? 'Verified' : 'Pending Verification'}
                  </span>

                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => handleRemoveDependent(m)}
                      title="Remove unverified dependent"
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Add Family Member Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 relative shadow-xl">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-xl font-bold text-gray-900">Add Family Member</h2>
            <p className="text-xs text-gray-500 mt-1 mb-4">
              Register a dependent under Household <strong>{householdCode}</strong>. Barangay
              Staff will verify this record during review.
            </p>

            <form onSubmit={handleAddMember} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Maria De Leon"
                  value={memberForm.fullname}
                  onChange={(e) =>
                    setMemberForm({
                      ...memberForm,
                      fullname: e.target.value.replace(/[0-9]/g, ''),
                    })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Relationship *
                  </label>
                  <select
                    value={memberForm.household_relationship}
                    onChange={(e) =>
                      setMemberForm({
                        ...memberForm,
                        household_relationship: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white"
                  >
                    {DEPENDENT_RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    required
                    min="1900-01-01"
                    max={new Date().toISOString().split('T')[0]}
                    value={memberForm.birthday}
                    onChange={(e) => {
                      const nextBirthday = e.target.value
                      const nextAge = getAgeFromBirthday(nextBirthday)
                      setMemberForm({
                        ...memberForm,
                        birthday: nextBirthday,
                        email: nextAge !== null && nextAge >= 18 ? memberForm.email : '',
                      })
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Sex
                  </label>
                  <select
                    value={memberForm.sex}
                    onChange={(e) => setMemberForm({ ...memberForm, sex: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white"
                  >
                    <option value="">Select...</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                    Sector / Category
                  </label>
                  <select
                    value={memberForm.category}
                    onChange={(e) =>
                      setMemberForm({ ...memberForm, category: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white"
                  >
                    {MEMBER_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Gmail Account{' '}
                  {isFormMemberAdult
                    ? '(Optional — Eligible to Claim Login)'
                    : '(Locked Until Age 18)'}
                </label>
                <input
                  type="email"
                  disabled={!isFormMemberAdult}
                  value={isFormMemberAdult ? memberForm.email : ''}
                  onChange={(e) =>
                    setMemberForm({ ...memberForm, email: e.target.value.trim() })
                  }
                  placeholder={
                    isFormMemberAdult
                      ? 'member@gmail.com'
                      : formMemberAge === null
                      ? 'Enter date of birth first to check age'
                      : `Minor (${formMemberAge} yrs old) — managed by Household Head`
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 disabled:bg-gray-100 disabled:text-gray-500 disabled:cursor-not-allowed"
                />
                {isFormMemberAdult && memberForm.email.trim() && (
                  <p className="text-[11px] text-[#0A3A2A] mt-1">
                    After saving, this member registers once on <strong>/register</strong> using
                    this Gmail to set their password and claim this record.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-xl font-bold text-sm hover:bg-[#155A43] disabled:opacity-50"
              >
                {saving ? 'Adding Family Member...' : 'Save Family Member'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Link Gmail Modal for Existing 18+ Dependents */}
      {linkingMember && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 relative shadow-xl">
            <button
              type="button"
              onClick={() => setLinkingMember(null)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X className="w-5 h-5" />
            </button>

            <h2 className="text-lg font-bold text-gray-900">Link Gmail Account</h2>
            <p className="text-xs text-gray-500 mt-1 mb-4">
              Pre-authorize a Gmail for <strong>{linkingMember.fullname}</strong> (18+). They
              will activate their own password by registering once on <strong>/register</strong>.
            </p>

            <form onSubmit={handleLinkEmailSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Member Gmail *
                </label>
                <input
                  type="email"
                  required
                  placeholder="member@gmail.com"
                  value={linkEmailInput}
                  onChange={(e) => setLinkEmailInput(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-xl font-bold text-sm hover:bg-[#155A43] disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Pre-Linked Gmail'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}