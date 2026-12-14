'use client'

import { useState, useEffect, Suspense } from 'react'
import { useSearchParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import {
  Search,
  UserPlus,
  Eye,
  X,
  FileText,
  Phone,
  MapPin,
  Home,
  Upload,
  User,
  ShieldCheck,
  Pencil,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Calendar,
} from 'lucide-react'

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

function ResidentsContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const [residents, setResidents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [accountTab, setAccountTab] = useState<'active' | 'unconfirmed'>('active')
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [isAdding, setIsAdding] = useState(false)
  const [viewingResident, setViewingResident] = useState<any | null>(null)
  const [isEditingResident, setIsEditingResident] = useState(false)
  const [savingEdit, setSavingEdit] = useState(false)
  const [residentRequests, setResidentRequests] = useState<any[]>([])
  const [residentCorrections, setResidentCorrections] = useState<any[]>([])
  const [verifierName, setVerifierName] = useState('')

  const [maxBirthDate, setMaxBirthDate] = useState('')
  const minBirthDate = '1900-01-01'

  const [formData, setFormData] = useState({
    fullname: '',
    email: '',
    contact: '',
    birthday: '',
    sex: '',
    civil_status: '',
    address: '',
    purok: 'Purok 1',
    category: 'Regular Resident',
    household_number: '',
    emergency_contact_name: '',
    emergency_contact_number: '',
    emergency_contact_relationship: '',
    valid_id_uploaded: false,
    verification_status: 'Pending',
  })

  const [editFormData, setEditFormData] = useState({
    fullname: '',
    email: '',
    contact: '',
    birthday: '',
    sex: '',
    civil_status: '',
    occupation: '',
    address: '',
    purok: 'Purok 1',
    category: 'Regular Resident',
    household_number: '',
    household_head: '',
    household_members: 1,
    emergency_contact_name: '',
    emergency_contact_number: '',
    emergency_contact_relationship: '',
    verification_status: 'Pending',
  })

  useEffect(() => {
    const today = new Date()
    const maxAllowedDate = new Date(
      today.getFullYear() - 10,
      today.getMonth(),
      today.getDate()
    )
    setMaxBirthDate(maxAllowedDate.toISOString().split('T')[0])
    fetchResidents()
  }, [])

  // Auto-open Add New Resident modal when navigated via ?action=add
  useEffect(() => {
    if (searchParams.get('action') === 'add') {
      setIsAdding(true)
      router.replace('/dashboard/residents', { scroll: false })
    }
  }, [searchParams, router])

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 4000)
  }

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

  const fetchResidents = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'resident')
      .order('fullname', { ascending: true })
    if (data) setResidents(data)
    setLoading(false)
  }

  // Classify confirmed/active residents vs unconfirmed/typo registrations
  const isConfirmedOrActiveResident = (r: any) => {
    const hasConfirmedEmail = Boolean(r.email_confirmed_at)
    const cleanName = (r.fullname || r.full_name || '').trim()
    const hasRealName = cleanName.length > 0 && cleanName.toLowerCase() !== 'unnamed'
    const isVerifiedOrSubmitted =
      r.verification_status?.toLowerCase() === 'verified' || Boolean(r.valid_id_uploaded)

    return hasConfirmedEmail || (hasRealName && isVerifiedOrSubmitted) || hasRealName
  }

  const handleViewResident = async (resident: any) => {
    setViewingResident(resident)
    setIsEditingResident(false)
    setVerifierName('')
    setEditFormData({
      fullname: resident.fullname || resident.full_name || '',
      email: resident.email || '',
      contact: resident.contact || '',
      birthday: resident.birthday || '',
      sex: resident.sex || '',
      civil_status: resident.civil_status || '',
      occupation: resident.occupation || '',
      address: resident.address || '',
      purok: resident.purok || 'Purok 1',
      category: resident.category || 'Regular Resident',
      household_number: resident.household_number || resident.household_id || '',
      household_head: resident.household_head || '',
      household_members: Number(resident.household_members) || 1,
      emergency_contact_name: resident.emergency_contact_name || '',
      emergency_contact_number: resident.emergency_contact_number || '',
      emergency_contact_relationship: resident.emergency_contact_relationship || '',
      verification_status: resident.verification_status || 'Pending',
    })

    const [{ data: reqs }, { data: corrs }] = await Promise.all([
      supabase
        .from('document_requests')
        .select('*')
        .eq('user_id', resident.id)
        .order('date_requested', { ascending: false }),
      supabase
        .from('correction_requests')
        .select('*')
        .eq('user_id', resident.id)
        .order('created_at', { ascending: false }),
    ])

    setResidentRequests(reqs || [])
    setResidentCorrections(corrs || [])

    if (resident.verified_by) {
      const { data: adminData } = await supabase
        .from('profiles')
        .select('fullname, email')
        .eq('id', resident.verified_by)
        .single()
      if (adminData) {
        setVerifierName(adminData.fullname || adminData.email || 'Barangay Staff')
      }
    }
  }

  const handleSaveResidentEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!viewingResident) return

    if (!editFormData.fullname.trim() || /\d/.test(editFormData.fullname)) {
      showToast('error', 'Please enter a valid full name (letters only).')
      return
    }

    if (editFormData.birthday && !isValidBirthDate(editFormData.birthday)) {
      showToast('error', 'Resident must be at least 10 years old (no future years).')
      return
    }

    if (editFormData.contact && !PH_MOBILE_REGEX.test(editFormData.contact)) {
      showToast('error', 'Contact number must be 11 digits starting with 09.')
      return
    }

    if (
      editFormData.emergency_contact_number &&
      !PH_MOBILE_REGEX.test(editFormData.emergency_contact_number)
    ) {
      showToast('error', 'Emergency contact number must be 11 digits starting with 09.')
      return
    }

    setSavingEdit(true)

    const hhValue = editFormData.household_number.trim()

    const updatedPayload = {
      fullname: editFormData.fullname.trim(),
      contact: editFormData.contact,
      birthday: editFormData.birthday || null,
      sex: editFormData.sex,
      civil_status: editFormData.civil_status,
      occupation: editFormData.occupation.trim(),
      address: editFormData.address.trim(),
      purok: editFormData.purok,
      category: editFormData.category,
      household_number: hhValue,
      household_id: hhValue,
      household_head: editFormData.household_head.trim(),
      household_members: Math.max(1, Math.min(30, Number(editFormData.household_members) || 1)),
      emergency_contact_name: editFormData.emergency_contact_name.trim(),
      emergency_contact_number: editFormData.emergency_contact_number,
      emergency_contact_relationship: editFormData.emergency_contact_relationship,
      verification_status: editFormData.verification_status,
    }

    const { error } = await supabase
      .from('profiles')
      .update(updatedPayload)
      .eq('id', viewingResident.id)

    if (error) {
      showToast('error', 'Error updating resident record: ' + error.message)
    } else {
      const merged = { ...viewingResident, ...updatedPayload }
      setViewingResident(merged)
      setResidents((prev) => prev.map((r) => (r.id === merged.id ? merged : r)))
      setIsEditingResident(false)
      showToast('success', 'Resident record updated successfully.')
    }

    setSavingEdit(false)
  }

  const handleDeleteUnconfirmed = async (residentId: string, email: string) => {
    if (!confirm(`Remove unverified/typo sign-up (${email || 'Unnamed'}) from the list?`)) {
      return
    }

    const { error } = await supabase.from('profiles').delete().eq('id', residentId)
    if (error) {
      showToast('error', 'Error deleting record: ' + error.message)
    } else {
      setResidents((prev) => prev.filter((r) => r.id !== residentId))
      if (viewingResident?.id === residentId) setViewingResident(null)
      showToast('success', 'Unverified/typo record removed.')
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.fullname.trim() || /\d/.test(formData.fullname)) {
      showToast('error', 'Full name must contain letters only.')
      return
    }

    if (!PH_MOBILE_REGEX.test(formData.contact)) {
      showToast('error', 'Contact number must be 11 digits starting with 09.')
      return
    }

    if (formData.birthday && !isValidBirthDate(formData.birthday)) {
      showToast('error', 'Resident must be at least 10 years old (no future years).')
      return
    }

    if (
      formData.emergency_contact_number &&
      !PH_MOBILE_REGEX.test(formData.emergency_contact_number)
    ) {
      showToast('error', 'Emergency contact number must be 11 digits starting with 09.')
      return
    }

    const fakeId = crypto.randomUUID()
    const hhValue = formData.household_number.trim()

    const { error } = await supabase.from('profiles').insert({
      id: fakeId,
      email: formData.email.trim().toLowerCase(),
      email_confirmed_at: new Date().toISOString(),
      fullname: formData.fullname.trim(),
      contact: formData.contact,
      birthday: formData.birthday || null,
      sex: formData.sex,
      civil_status: formData.civil_status,
      address: formData.address.trim(),
      purok: formData.purok,
      category: formData.category,
      household_number: hhValue,
      household_id: hhValue,
      emergency_contact_name: formData.emergency_contact_name.trim(),
      emergency_contact_number: formData.emergency_contact_number,
      emergency_contact_relationship: formData.emergency_contact_relationship,
      valid_id_uploaded: formData.valid_id_uploaded,
      verification_status: 'Verified',
      role: 'resident',
    })

    if (error) {
      showToast('error', 'Error adding resident: ' + error.message)
    } else {
      setIsAdding(false)
      setFormData({
        fullname: '',
        email: '',
        contact: '',
        birthday: '',
        sex: '',
        civil_status: '',
        address: '',
        purok: 'Purok 1',
        category: 'Regular Resident',
        household_number: '',
        emergency_contact_name: '',
        emergency_contact_number: '',
        emergency_contact_relationship: '',
        valid_id_uploaded: false,
        verification_status: 'Pending',
      })
      showToast('success', 'New resident added and verified.')
      fetchResidents()
    }
  }

  const activeResidents = residents.filter(isConfirmedOrActiveResident)
  const unconfirmedResidents = residents.filter((r) => !isConfirmedOrActiveResident(r))

  const filtered = (accountTab === 'active' ? activeResidents : unconfirmedResidents).filter(
    (r) =>
      (r.fullname || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (r.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) return <div className="p-8 text-center text-gray-500">Loading residents...</div>

  return (
    <AdminGuard>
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

      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Residents</h1>
            <p className="text-gray-500 mt-1">
              Manage resident records, edit details, and filter unverified sign-ups.
            </p>
          </div>
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-2 bg-[#0A3A2A] text-white px-4 py-2.5 rounded-xl font-semibold hover:bg-[#155A43]"
          >
            <UserPlus className="w-4 h-4" /> Add New Resident
          </button>
        </div>

        {/* Account Filter Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAccountTab('active')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              accountTab === 'active'
                ? 'bg-[#0A3A2A] text-white shadow-sm'
                : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
            }`}
          >
            Active Residents ({activeResidents.length})
          </button>
          <button
            type="button"
            onClick={() => setAccountTab('unconfirmed')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
              accountTab === 'unconfirmed'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            Unverified / Typo Sign-Ups ({unconfirmedResidents.length})
          </button>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 shadow-sm">
          <div className="p-4 border-b">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search residents by name or email..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 text-xs text-gray-500 uppercase border-b">
                <tr>
                  <th className="px-6 py-3">Name</th>
                  <th className="px-6 py-3">Purok</th>
                  <th className="px-6 py-3">Category</th>
                  <th className="px-6 py-3">Household</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-8 text-center text-sm text-gray-500">
                      {accountTab === 'active'
                        ? 'No active residents match your search.'
                        : 'No unverified or incomplete sign-ups found.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((r) => (
                    <tr key={r.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <p className="font-bold text-sm text-gray-900">{r.fullname || 'Unnamed'}</p>
                        <p className="text-xs text-gray-500">
                          {r.email || 'Managed by Household Head'}
                        </p>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-700">{r.purok || '-'}</td>
                      <td className="px-6 py-4">
                        <span className="text-xs bg-gray-100 text-gray-700 px-2 py-1 rounded">
                          {r.category || 'Regular'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm font-mono text-gray-700">
                        {r.household_number || r.household_id || '-'}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`text-xs font-bold px-2 py-1 rounded ${
                            r.verification_status === 'Verified'
                              ? 'bg-green-100 text-green-700'
                              : r.verification_status === 'Rejected'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-yellow-100 text-yellow-700'
                          }`}
                        >
                          {r.verification_status || 'Pending'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => handleViewResident(r)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-sm font-semibold text-[#0A3A2A] bg-[#E8F5F1] border border-[#0A3A2A]/20 rounded-lg hover:bg-[#d0ebe1]"
                        >
                          <Eye className="w-4 h-4" /> View
                        </button>
                        {accountTab === 'unconfirmed' && (
                          <button
                            onClick={() => handleDeleteUnconfirmed(r.id, r.email)}
                            title="Delete unverified/typo sign-up"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-sm font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ADD RESIDENT MODAL */}
      {isAdding && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              onClick={() => setIsAdding(false)}
              className="absolute top-4 right-4 text-gray-400 hover:text-gray-600"
            >
              <X className="w-6 h-6" />
            </button>
            <h2 className="text-2xl font-bold text-gray-900 mb-4">Add New Resident</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.fullname}
                    onChange={(e) =>
                      setFormData({ ...formData, fullname: e.target.value.replace(/[0-9]/g, '') })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">Email *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">
                    Contact Number (09...) *
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="09171234567"
                    required
                    value={formData.contact}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        contact: e.target.value.replace(/\D/g, '').slice(0, 11),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">
                    Birthday (Age 10+)
                  </label>
                  <input
                    type="date"
                    min={minBirthDate}
                    max={maxBirthDate || undefined}
                    value={formData.birthday}
                    onChange={(e) => setFormData({ ...formData, birthday: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">Sex</label>
                  <select
                    value={formData.sex}
                    onChange={(e) => setFormData({ ...formData, sex: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  >
                    <option value="">Select...</option>
                    <option>Male</option>
                    <option>Female</option>
                    <option>Prefer not to say</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">Civil Status</label>
                  <select
                    value={formData.civil_status}
                    onChange={(e) => setFormData({ ...formData, civil_status: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  >
                    <option value="">Select...</option>
                    <option>Single</option>
                    <option>Married</option>
                    <option>Widowed</option>
                    <option>Separated</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-bold text-gray-900 mb-1">Address</label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">Purok / Zone</label>
                  <select
                    value={formData.purok}
                    onChange={(e) => setFormData({ ...formData, purok: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  >
                    <option>Purok 1</option>
                    <option>Purok 2</option>
                    <option>Purok 3</option>
                    <option>Purok 4</option>
                    <option>Purok 5</option>
                    <option>Purok 6</option>
                    <option>Purok 7</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">
                    Resident Category
                  </label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  >
                    <option>Regular Resident</option>
                    <option>Senior Citizen</option>
                    <option>PWD</option>
                    <option>Solo Parent</option>
                    <option>Student</option>
                    <option>Business Owner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-bold text-gray-900 mb-1">
                    Household Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. HH-LAM-P1-001"
                    value={formData.household_number}
                    onChange={(e) => setFormData({ ...formData, household_number: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                </div>
              </div>

              {/* Emergency Contact (Family / Relatives Only) */}
              <div className="pt-2 border-t border-gray-200">
                <h3 className="text-sm font-bold text-gray-900 mb-2">
                  Emergency Contact (Family / Relative Only)
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <input
                    type="text"
                    placeholder="Relative's Full Name"
                    value={formData.emergency_contact_name}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        emergency_contact_name: e.target.value.replace(/[0-9]/g, ''),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={11}
                    placeholder="09XXXXXXXXX"
                    value={formData.emergency_contact_number}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        emergency_contact_number: e.target.value.replace(/\D/g, '').slice(0, 11),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900"
                  />
                  <select
                    value={formData.emergency_contact_relationship}
                    onChange={(e) =>
                      setFormData({ ...formData, emergency_contact_relationship: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-gray-900 bg-white"
                  >
                    <option value="">Select Relationship</option>
                    {FAMILY_RELATIONSHIPS.map((rel) => (
                      <option key={rel} value={rel}>
                        {rel}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Upload ID */}
              <div>
                <label className="block text-sm font-bold text-gray-900 mb-1">Upload Valid ID</label>
                {formData.valid_id_uploaded ? (
                  <div className="flex items-center justify-between bg-green-50 border border-green-200 p-3 rounded-lg">
                    <span className="text-sm font-medium text-green-800 flex items-center gap-2">
                      <FileText className="w-4 h-4" /> ID Uploaded
                    </span>
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, valid_id_uploaded: false })}
                      className="text-red-500 hover:text-red-700"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => setFormData({ ...formData, valid_id_uploaded: true })}
                    className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center cursor-pointer hover:bg-gray-50"
                  >
                    <Upload className="w-6 h-6 text-gray-400 mx-auto mb-1" />
                    <p className="text-xs text-gray-600">Click to upload ID (JPG, PNG, PDF)</p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-lg font-bold hover:bg-[#155A43]"
              >
                Save Resident
              </button>
            </form>
          </div>
        </div>
      )}

      {/* VIEW & EDIT RESIDENT DETAILS DRAWER */}
      {viewingResident && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-end z-50">
          <div className="bg-white h-full w-full max-w-xl shadow-2xl overflow-y-auto">
            <div className="p-6 border-b flex justify-between items-center bg-[#0A3A2A] text-white">
              <h2 className="text-lg font-bold">
                {isEditingResident ? 'Edit Resident Record' : 'Resident Details'}
              </h2>
              <div className="flex items-center gap-2">
                {!isEditingResident ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingResident(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit Record
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditingResident(false)}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    Cancel Edit
                  </button>
                )}
                <button onClick={() => setViewingResident(null)}>
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {isEditingResident ? (
              <form onSubmit={handleSaveResidentEdit} className="p-6 space-y-4">
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                  <strong>Barangay Captain Override:</strong> Update incorrect resident details below.
                  Changes take effect immediately on the resident's profile.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">Full Name *</label>
                    <input
                      type="text"
                      required
                      value={editFormData.fullname}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          fullname: e.target.value.replace(/[0-9]/g, ''),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Birthday (Age 10+)
                    </label>
                    <input
                      type="date"
                      min={minBirthDate}
                      max={maxBirthDate || undefined}
                      value={editFormData.birthday}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, birthday: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Contact Number (09...)
                    </label>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="09171234567"
                      value={editFormData.contact}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          contact: e.target.value.replace(/\D/g, '').slice(0, 11),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Sex</label>
                    <select
                      value={editFormData.sex}
                      onChange={(e) => setEditFormData({ ...editFormData, sex: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    >
                      <option value="">Select...</option>
                      <option>Male</option>
                      <option>Female</option>
                      <option>Prefer not to say</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Civil Status</label>
                    <select
                      value={editFormData.civil_status}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, civil_status: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    >
                      <option value="">Select...</option>
                      <option>Single</option>
                      <option>Married</option>
                      <option>Widowed</option>
                      <option>Separated</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">Occupation</label>
                    <input
                      type="text"
                      value={editFormData.occupation}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, occupation: e.target.value })
                      }
                      placeholder="e.g. Student, Teacher, Fisherman"
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">Address</label>
                    <input
                      type="text"
                      value={editFormData.address}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, address: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Purok</label>
                    <select
                      value={editFormData.purok}
                      onChange={(e) => setEditFormData({ ...editFormData, purok: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    >
                      <option>Purok 1</option>
                      <option>Purok 2</option>
                      <option>Purok 3</option>
                      <option>Purok 4</option>
                      <option>Purok 5</option>
                      <option>Purok 6</option>
                      <option>Purok 7</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">Category</label>
                    <select
                      value={editFormData.category}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, category: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    >
                      <option>Regular Resident</option>
                      <option>Senior Citizen</option>
                      <option>PWD</option>
                      <option>Solo Parent</option>
                      <option>Student</option>
                      <option>Business Owner</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Household Number
                    </label>
                    <input
                      type="text"
                      value={editFormData.household_number}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, household_number: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Verification Status
                    </label>
                    <select
                      value={editFormData.verification_status}
                      onChange={(e) =>
                        setEditFormData({ ...editFormData, verification_status: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Verified">Verified</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Head of Household
                    </label>
                    <input
                      type="text"
                      value={editFormData.household_head}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          household_head: e.target.value.replace(/[0-9]/g, ''),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Total Family Members
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={editFormData.household_members}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          household_members: Math.max(1, Math.min(30, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-gray-200 space-y-3">
                  <p className="text-xs font-bold text-gray-700 uppercase">
                    Emergency Contact (Family / Relative)
                  </p>
                  <input
                    type="text"
                    placeholder="Relative's Full Name"
                    value={editFormData.emergency_contact_name}
                    onChange={(e) =>
                      setEditFormData({
                        ...editFormData,
                        emergency_contact_name: e.target.value.replace(/[0-9]/g, ''),
                      })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={11}
                      placeholder="09XXXXXXXXX"
                      value={editFormData.emergency_contact_number}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          emergency_contact_number: e.target.value.replace(/\D/g, '').slice(0, 11),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900"
                    />
                    <select
                      value={editFormData.emergency_contact_relationship}
                      onChange={(e) =>
                        setEditFormData({
                          ...editFormData,
                          emergency_contact_relationship: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 bg-white"
                    >
                      <option value="">Relationship</option>
                      {FAMILY_RELATIONSHIPS.map((rel) => (
                        <option key={rel} value={rel}>
                          {rel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex gap-3 pt-4">
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="flex-1 bg-[#0A3A2A] text-white py-2.5 rounded-xl font-bold text-sm hover:bg-[#155A43] disabled:opacity-50"
                  >
                    {savingEdit ? 'Saving...' : 'Save Corrected Record'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleDeleteUnconfirmed(viewingResident.id, viewingResident.email)
                    }
                    className="px-4 py-2.5 rounded-xl bg-red-50 text-red-700 border border-red-200 text-sm font-bold hover:bg-red-100"
                  >
                    Delete
                  </button>
                </div>
              </form>
            ) : (
              <div className="p-6 space-y-6">
                {/* Profile Section */}
                <div className="flex items-center gap-4">
                  {viewingResident.avatar_url ? (
                    <img
                      src={viewingResident.avatar_url}
                      alt={viewingResident.fullname || 'Resident'}
                      className="w-16 h-16 rounded-full object-cover border-2 border-[#0A3A2A]"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-full bg-gray-100 border-2 border-[#0A3A2A] flex items-center justify-center text-xl font-bold text-[#0A3A2A]">
                      {(viewingResident.fullname || viewingResident.full_name || '?')
                        .charAt(0)
                        .toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="text-xl font-bold text-gray-900">
                      {viewingResident.fullname || viewingResident.full_name || 'Unnamed'}
                    </h3>
                    <p className="text-sm text-gray-500">
                      {viewingResident.email || 'Managed by Household Head (no login email)'}
                    </p>
                    <p className="text-xs font-mono text-gray-400 mt-1">
                      ID: {viewingResident.id.slice(0, 8).toUpperCase()}
                    </p>
                  </div>
                </div>

                {/* Personal Info Grid */}
                <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                  <InfoField
                    icon={<Phone className="w-3 h-3" />}
                    label="Contact"
                    value={viewingResident.contact}
                  />
                  <InfoField
                    icon={<Calendar className="w-3 h-3" />}
                    label="Birthday"
                    value={viewingResident.birthday}
                  />
                  <InfoField
                    icon={<MapPin className="w-3 h-3" />}
                    label="Address"
                    value={viewingResident.address}
                  />
                  <InfoField
                    icon={<Home className="w-3 h-3" />}
                    label="Purok"
                    value={viewingResident.purok}
                  />
                  <InfoField
                    icon={<User className="w-3 h-3" />}
                    label="Sex"
                    value={viewingResident.sex}
                  />
                  <InfoField
                    icon={<User className="w-3 h-3" />}
                    label="Civil Status"
                    value={viewingResident.civil_status}
                  />
                  <InfoField
                    icon={<User className="w-3 h-3" />}
                    label="Occupation"
                    value={viewingResident.occupation}
                  />
                  <InfoField
                    icon={<ShieldCheck className="w-3 h-3" />}
                    label="Category"
                    value={viewingResident.category}
                  />
                  <InfoField
                    icon={<ShieldCheck className="w-3 h-3" />}
                    label="Verification"
                    value={viewingResident.verification_status}
                  />
                </div>

                {/* Household Information */}
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-2">Household Information</h4>
                  <div className="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg">
                    <InfoField
                      icon={<Home className="w-3 h-3" />}
                      label="Household ID"
                      value={viewingResident.household_number || viewingResident.household_id}
                    />
                    <InfoField
                      icon={<User className="w-3 h-3" />}
                      label="Head of Household"
                      value={viewingResident.household_head}
                    />
                    <InfoField
                      icon={<User className="w-3 h-3" />}
                      label="Total Family Members"
                      value={viewingResident.household_members}
                    />
                    <InfoField
                      icon={<User className="w-3 h-3" />}
                      label="Relationship"
                      value={
                        viewingResident.household_relationship
                          ? `${viewingResident.household_relationship}${
                              viewingResident.is_dependent ? ' (Dependent)' : ''
                            }`
                          : viewingResident.is_dependent
                          ? 'Dependent'
                          : 'Head'
                      }
                    />
                  </div>
                </div>

                {/* Valid ID & Verification Audit Trail */}
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-2">
                    Valid ID &amp; Verification
                  </h4>
                  <div className="bg-[#E8F5F1] border border-[#0A3A2A]/20 p-3 rounded-lg text-sm space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-gray-900">
                        {viewingResident.valid_id_uploaded || viewingResident.id_url
                          ? 'Valid ID Uploaded'
                          : 'No Valid ID Uploaded'}
                      </span>
                      {viewingResident.id_url && (
                        <a
                          href={viewingResident.id_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-[#0A3A2A] underline"
                        >
                          View ID
                        </a>
                      )}
                    </div>
                    {(verifierName || viewingResident.verified_at) && (
                      <p className="text-xs text-gray-600">
                        Reviewed by {verifierName || 'Barangay Staff'}
                        {viewingResident.verified_at
                          ? ` on ${new Date(viewingResident.verified_at).toLocaleDateString()}`
                          : ''}
                      </p>
                    )}
                    {viewingResident.verification_notes && (
                      <p className="text-xs text-gray-700 italic">
                        Notes: &ldquo;{viewingResident.verification_notes}&rdquo;
                      </p>
                    )}
                  </div>
                </div>

                {/* Emergency Contact */}
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-2">Emergency Contact</h4>
                  <div className="bg-red-50 border border-red-100 p-3 rounded-lg text-sm">
                    {viewingResident.emergency_contact_name ||
                    viewingResident.emergency_contact_number ||
                    viewingResident.emergency_contact_relationship ? (
                      <>
                        <p className="font-bold text-gray-900">
                          {viewingResident.emergency_contact_name || '-'}
                        </p>
                        <p className="text-gray-600">
                          {viewingResident.emergency_contact_number || '-'} •{' '}
                          {viewingResident.emergency_contact_relationship || '-'}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-gray-500">No emergency contact provided.</p>
                    )}
                  </div>
                </div>

                {/* Correction Requests */}
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-2">
                    Correction Requests ({residentCorrections.length})
                  </h4>
                  {residentCorrections.length === 0 ? (
                    <p className="text-xs text-gray-500">No correction requests yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {residentCorrections.map((c: any) => (
                        <div
                          key={c.id}
                          className="flex justify-between items-center gap-2 p-2 border border-gray-100 rounded text-sm"
                        >
                          <div>
                            <p className="font-semibold text-gray-900">
                              {c.field_name === 'fullname' ? 'Full Name' : 'Date of Birth'}:{' '}
                              {c.requested_value}
                            </p>
                            {c.reason && <p className="text-xs text-gray-500">{c.reason}</p>}
                          </div>
                          <span
                            className={`text-xs font-bold px-2 py-1 rounded ${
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
                </div>

                {/* Requests */}
                <div>
                  <h4 className="text-sm font-bold text-gray-900 mb-2 flex items-center gap-2">
                    <FileText className="w-4 h-4" /> Recent Requests ({residentRequests.length})
                  </h4>
                  {residentRequests.length === 0 ? (
                    <p className="text-xs text-gray-500">No requests yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {residentRequests.map((req: any) => (
                        <div
                          key={req.id}
                          className="flex justify-between items-center p-2 border border-gray-100 rounded text-sm"
                        >
                          <div>
                            <p className="font-semibold text-gray-900">{req.document_type}</p>
                            <p className="text-xs text-gray-500">
                              {new Date(req.date_requested).toLocaleDateString()}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-bold px-2 py-1 rounded ${
                              req.status === 'Approved' || req.status === 'Released'
                                ? 'bg-green-100 text-green-700'
                                : req.status === 'Pending'
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </AdminGuard>
  )
}

function InfoField({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value?: string | number | null
}) {
  return (
    <div>
      <p className="text-xs font-semibold text-gray-500 uppercase flex items-center gap-1">
        {icon} {label}
      </p>
      <p className="text-sm font-medium text-gray-900">
        {value !== null && value !== undefined && value !== '' ? value : '-'}
      </p>
    </div>
  )
}

export default function ResidentsPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-gray-500">Loading residents...</div>}>
      <ResidentsContent />
    </Suspense>
  )
}