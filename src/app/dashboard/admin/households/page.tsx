'use client'

import { useState, useEffect, useMemo } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import {
  Home,
  Search,
  Users,
  MapPin,
  ChevronDown,
  ChevronUp,
  Eye,
  Pencil,
  CheckCircle2,
  FileText,
  Archive,
  X,
  AlertTriangle,
  ShieldCheck,
  HeartHandshake,
  History,
  Printer,
  AlertCircle,
} from 'lucide-react'

const PUROK_OPTIONS = [
  'All Puroks',
  'Purok 1',
  'Purok 2',
  'Purok 3',
  'Purok 4',
  'Purok 5',
  'Lower Katipunan',
  'Upper Katipunan',
]

const HOUSEHOLD_TYPES = [
  'Regular Household',
  'Senior Household',
  'Indigent Household',
  'Solo Parent',
  'PWD Household',
]

const ASSISTANCE_OPTIONS = [
  '4Ps (Pantawid Pamilya)',
  'Senior Citizen Allowance',
  'PWD Social Pension',
  'Barangay Assistance / AICS',
]

const RELATIONSHIP_OPTIONS = [
  'Head',
  'Spouse',
  'Mother',
  'Father',
  'Son',
  'Daughter',
  'Sibling',
  'Grandparent',
  'Relative',
]

interface HouseholdGroup {
  householdCode: string
  rawCodes: string[]
  headName: string
  purok: string
  address: string
  declaredTotal: number
  householdType: string
  assistancePrograms: string[]
  isArchived: boolean
  isVerified: boolean
  members: any[]
}

function getPurokCode(purok: string): string {
  const clean = (purok || '').toLowerCase().trim()
  if (clean.includes('lower')) return 'LK'
  if (clean.includes('upper')) return 'UK'
  const match = clean.match(/(\d+)/)
  if (match) return `P${match[1]}`
  return 'P1'
}

function calculateAge(birthday?: string | null): number | null {
  if (!birthday) return null
  const dob = new Date(birthday)
  if (Number.isNaN(dob.getTime())) return null
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const m = today.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--
  return age
}

export default function HouseholdManagementPage() {
  const [loading, setLoading] = useState(true)
  const [profiles, setProfiles] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [selectedPurok, setSelectedPurok] = useState('All Puroks')
  const [selectedType, setSelectedType] = useState('All Types')
  const [showArchived, setShowArchived] = useState(false)

  const [expandedCode, setExpandedCode] = useState<string | null>(null)
  const [activeHousehold, setActiveHousehold] = useState<HouseholdGroup | null>(null)
  const [drawerMode, setDrawerMode] = useState<'view' | 'edit'>('view')
  const [householdLogs, setHouseholdLogs] = useState<any[]>([])
  const [savingAction, setSavingAction] = useState(false)
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null)

  const [editState, setEditState] = useState({
    householdCode: '',
    headName: '',
    purok: 'Purok 1',
    address: '',
    declaredTotal: 1,
    householdType: 'Regular Household',
    assistancePrograms: [] as string[],
    memberRelationships: {} as Record<string, string>,
  })

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message })
    setTimeout(() => setToast(null), 3500)
  }

  const fetchProfiles = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('role', 'resident')
      .order('fullname', { ascending: true })

    if (data) setProfiles(data)
    setLoading(false)
  }

  useEffect(() => {
    fetchProfiles()
  }, [])

  // Build structured households with HH-LAM-P1-001 formatting
  const households = useMemo(() => {
    const map = new Map<string, HouseholdGroup>()
    const purokCounters: Record<string, number> = {}

    profiles.forEach((resident) => {
      const purok = resident.purok || 'Purok 1'
      const purokCode = getPurokCode(purok)
      const existingCode = (resident.household_number || resident.household_id || '').trim()

      // Normalize legacy/temporary IDs into HH-LAM-P1-001 format
      let normalizedCode = existingCode
      if (
        !existingCode ||
        existingCode.startsWith('HH-UNASSIGNED') ||
        /^HH-2026-[A-Z0-9]{3}$/i.test(existingCode)
      ) {
        purokCounters[purokCode] = (purokCounters[purokCode] || 0) + 1
        normalizedCode = `HH-LAM-${purokCode}-${String(purokCounters[purokCode]).padStart(3, '0')}`
      }

      if (!map.has(normalizedCode)) {
        // Infer household type if not explicitly set
        let inferredType = resident.household_type || 'Regular Household'
        const age = calculateAge(resident.birthday)
        if (!resident.household_type) {
          if (resident.category === 'Senior Citizen' || (age !== null && age >= 60)) {
            inferredType = 'Senior Household'
          } else if (resident.category === 'PWD') {
            inferredType = 'PWD Household'
          } else if (resident.category === 'Solo Parent') {
            inferredType = 'Solo Parent'
          }
        }

        map.set(normalizedCode, {
          householdCode: normalizedCode,
          rawCodes: existingCode ? [existingCode] : [],
          headName: resident.household_head || resident.fullname || 'Unassigned Head',
          purok,
          address: resident.address || 'Barangay Lamion, Bongao, Tawi-Tawi',
          declaredTotal: Math.max(1, Number(resident.household_members) || 1),
          householdType: inferredType,
          assistancePrograms: Array.isArray(resident.assistance_programs)
            ? resident.assistance_programs
            : [],
          isArchived: Boolean(resident.is_archived),
          isVerified: resident.verification_status?.toLowerCase() === 'verified',
          members: [],
        })
      }

      const group = map.get(normalizedCode)!
      group.members.push(resident)

      if (existingCode && !group.rawCodes.includes(existingCode)) {
        group.rawCodes.push(existingCode)
      }
      if (resident.household_head) {
        group.headName = resident.household_head
      }
      if (Number(resident.household_members) > group.declaredTotal) {
        group.declaredTotal = Number(resident.household_members)
      }
      if (resident.household_type && resident.household_type !== 'Regular Household') {
        group.householdType = resident.household_type
      }
      if (Array.isArray(resident.assistance_programs) && resident.assistance_programs.length > 0) {
        group.assistancePrograms = Array.from(
          new Set([...group.assistancePrograms, ...resident.assistance_programs])
        )
      }
      // Household is verified if at least the head or all registered members are verified
      const verifiedMembers = group.members.filter(
        (m) => m.verification_status?.toLowerCase() === 'verified'
      )
      group.isVerified =
        verifiedMembers.length > 0 && verifiedMembers.length === group.members.length
    })

    return Array.from(map.values())
  }, [profiles])

  // Analytics metrics (excluding archived households)
  const activeHouseholds = households.filter((h) => !h.isArchived)
  const totalHouseholdsCount = activeHouseholds.length
  const totalFamilyMembersCount = activeHouseholds.reduce(
    (sum, h) => sum + Math.max(h.members.length, h.declaredTotal),
    0
  )
  const averageHouseholdSize =
    totalHouseholdsCount > 0
      ? (totalFamilyMembersCount / totalHouseholdsCount).toFixed(1)
      : '0.0'
  const incompleteHouseholdsCount = activeHouseholds.filter(
    (h) => h.members.length < h.declaredTotal
  ).length

  // Filtered households for display
  const filteredHouseholds = households.filter((h) => {
    if (!showArchived && h.isArchived) return false
    if (showArchived && !h.isArchived) return false

    if (selectedPurok !== 'All Puroks') {
      const inPurok =
        h.purok.toLowerCase() === selectedPurok.toLowerCase() ||
        h.address.toLowerCase().includes(selectedPurok.toLowerCase())
      if (!inPurok) return false
    }

    if (selectedType !== 'All Types' && h.householdType !== selectedType) {
      return false
    }

    const q = search.toLowerCase().trim()
    if (!q) return true

    return (
      h.householdCode.toLowerCase().includes(q) ||
      h.headName.toLowerCase().includes(q) ||
      h.purok.toLowerCase().includes(q) ||
      h.householdType.toLowerCase().includes(q) ||
      h.members.some((m) => (m.fullname || '').toLowerCase().includes(q))
    )
  })

  const openHouseholdDrawer = async (hh: HouseholdGroup, mode: 'view' | 'edit') => {
    setActiveHousehold(hh)
    setDrawerMode(mode)

    const relMap: Record<string, string> = {}
    hh.members.forEach((m, idx) => {
      relMap[m.id] =
        m.household_relationship ||
        (idx === 0 || (m.fullname || '').toLowerCase() === hh.headName.toLowerCase()
          ? 'Head'
          : 'Relative')
    })

    setEditState({
      householdCode: hh.householdCode,
      headName: hh.headName,
      purok: hh.purok,
      address: hh.address,
      declaredTotal: hh.declaredTotal,
      householdType: hh.householdType,
      assistancePrograms: hh.assistancePrograms,
      memberRelationships: relMap,
    })

    // Fetch audit history matching any member ID or household code
    const memberIds = hh.members.map((m) => m.id)
    const { data: logs } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(40)

    if (logs) {
      const relevant = logs.filter(
        (l) =>
          memberIds.includes(l.target_id) ||
          (l.details || '').toLowerCase().includes(hh.householdCode.toLowerCase()) ||
          hh.members.some((m) =>
            m.fullname ? (l.details || '').toLowerCase().includes(m.fullname.toLowerCase()) : false
          )
      )
      setHouseholdLogs(relevant)
    }
  }

  const handleVerifyHousehold = async (hh: HouseholdGroup) => {
    setSavingAction(true)
    const memberIds = hh.members.map((m) => m.id)

    const { error } = await supabase
      .from('profiles')
      .update({
        verification_status: 'Verified',
        verified_at: new Date().toISOString(),
        household_number: hh.householdCode,
        household_id: hh.householdCode,
      })
      .in('id', memberIds)

    if (error) {
      showToast('error', 'Failed to verify household: ' + error.message)
    } else {
      showToast('success', `${hh.householdCode} marked as Verified Household.`)
      await fetchProfiles()
      if (activeHousehold?.householdCode === hh.householdCode) {
        setActiveHousehold({ ...hh, isVerified: true })
      }
    }
    setSavingAction(false)
  }

  const handleArchiveHousehold = async (hh: HouseholdGroup) => {
    const nextArchiveState = !hh.isArchived
    if (
      !confirm(
        nextArchiveState
          ? `Archive household ${hh.householdCode} (${hh.headName})?`
          : `Restore household ${hh.householdCode} to active registry?`
      )
    ) {
      return
    }

    setSavingAction(true)
    const memberIds = hh.members.map((m) => m.id)

    const { error } = await supabase
      .from('profiles')
      .update({ is_archived: nextArchiveState })
      .in('id', memberIds)

    if (error) {
      showToast('error', 'Error updating archive status: ' + error.message)
    } else {
      showToast(
        'success',
        nextArchiveState
          ? `Household ${hh.householdCode} archived.`
          : `Household ${hh.householdCode} restored.`
      )
      setActiveHousehold(null)
      await fetchProfiles()
    }
    setSavingAction(false)
  }

  const handleSaveHouseholdEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeHousehold) return
    setSavingAction(true)

    try {
      for (const member of activeHousehold.members) {
        await supabase
          .from('profiles')
          .update({
            household_number: editState.householdCode.trim(),
            household_id: editState.householdCode.trim(),
            household_head: editState.headName.trim(),
            purok: editState.purok,
            address: editState.address.trim(),
            household_members: Number(editState.declaredTotal) || 1,
            household_type: editState.householdType,
            assistance_programs: editState.assistancePrograms,
            household_relationship: editState.memberRelationships[member.id] || 'Relative',
          })
          .eq('id', member.id)
      }

      showToast('success', `Household ${editState.householdCode} updated successfully.`)
      await fetchProfiles()
      setDrawerMode('view')
    } catch (err: any) {
      showToast('error', err?.message || 'Error saving household changes.')
    }

    setSavingAction(false)
  }

  const toggleAssistanceProgram = (program: string) => {
    setEditState((prev) => ({
      ...prev,
      assistancePrograms: prev.assistancePrograms.includes(program)
        ? prev.assistancePrograms.filter((p) => p !== program)
        : [...prev.assistancePrograms, program],
    }))
  }

  const handleGenerateHouseholdReport = (hh: HouseholdGroup) => {
    const printWindow = window.open('', '_blank', 'width=850,height=900')
    if (!printWindow) return

    const memberRows = hh.members
      .map(
        (m, i) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;">${i + 1}</td>
          <td style="padding:8px;border:1px solid #ddd;"><strong>${m.fullname || 'Unnamed'}</strong></td>
          <td style="padding:8px;border:1px solid #ddd;">${m.household_relationship || (i === 0 ? 'Head' : 'Member')}</td>
          <td style="padding:8px;border:1px solid #ddd;">${m.category || 'Regular Resident'}</td>
          <td style="padding:8px;border:1px solid #ddd;">${m.verification_status || 'Pending'}</td>
        </tr>`
      )
      .join('')

    printWindow.document.write(`
      <html>
        <head><title>Household Census Sheet - ${hh.householdCode}</title></head>
        <body style="font-family:sans-serif;padding:32px;color:#111;">
          <h2 style="margin:0;color:#0A3A2A;">BARANGAY LAMION — HOUSEHOLD CENSUS RECORD</h2>
          <p style="margin:4px 0 20px;color:#555;font-size:13px;">Municipality of Bongao, Province of Tawi-Tawi</p>
          <table style="width:100%;border-collapse:collapse;margin-bottom:20px;font-size:13px;">
            <tr><td style="padding:6px;border:1px solid #ddd;"><strong>Household ID:</strong> ${hh.householdCode}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>Purok:</strong> ${hh.purok}</td></tr>
            <tr><td style="padding:6px;border:1px solid #ddd;"><strong>Head of Household:</strong> ${hh.headName}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>Classification:</strong> ${hh.householdType}</td></tr>
            <tr><td style="padding:6px;border:1px solid #ddd;"><strong>Address:</strong> ${hh.address}</td>
                <td style="padding:6px;border:1px solid #ddd;"><strong>Status:</strong> ${hh.isVerified ? 'Verified Household' : 'Pending Verification'}</td></tr>
            <tr><td colspan="2" style="padding:6px;border:1px solid #ddd;"><strong>Social Assistance Programs:</strong> ${
              hh.assistancePrograms.length ? hh.assistancePrograms.join(', ') : 'None recorded'
            }</td></tr>
          </table>
          <h3 style="font-size:15px;margin-bottom:8px;">Registered Household Members (${hh.members.length} of ${hh.declaredTotal} Declared)</h3>
          <table style="width:100%;border-collapse:collapse;font-size:13px;">
            <thead>
              <tr style="background:#f3f4f6;">
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">#</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Full Name</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Relationship</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Sector / Category</th>
                <th style="padding:8px;border:1px solid #ddd;text-align:left;">Verification</th>
              </tr>
            </thead>
            <tbody>${memberRows}</tbody>
          </table>
          <p style="margin-top:32px;font-size:12px;color:#666;">Generated via LamionLink Barangay Management System on ${new Date().toLocaleDateString()}</p>
          <script>window.print();</script>
        </body>
      </html>
    `)
    printWindow.document.close()
  }

  return (
    <AdminGuard>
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

      <div className="max-w-6xl mx-auto space-y-6 pb-16">
        {/* Header */}
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2.5">
              <Home className="w-7 h-7 text-[#0A3A2A]" /> Household Registry
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Central family census, social welfare classification, and household verification for
              Barangay Lamion.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowArchived(!showArchived)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border transition ${
              showArchived
                ? 'bg-gray-800 text-white border-gray-800'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
            }`}
          >
            <Archive className="w-3.5 h-3.5" />
            {showArchived ? 'Viewing Archived Households' : 'View Archived'}
          </button>
        </div>

        {/* 5. Household Analytics Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <AnalyticsCard
            label="Total Households"
            value={totalHouseholdsCount}
            sub="Active family units"
            icon={<Home className="w-5 h-5 text-[#0A3A2A]" />}
          />
          <AnalyticsCard
            label="Total Family Members"
            value={totalFamilyMembersCount.toLocaleString()}
            sub="Declared census population"
            icon={<Users className="w-5 h-5 text-blue-600" />}
          />
          <AnalyticsCard
            label="Average Household Size"
            value={averageHouseholdSize}
            sub="Members per household"
            icon={<HeartHandshake className="w-5 h-5 text-emerald-600" />}
          />
          <AnalyticsCard
            label="Incomplete Households"
            value={incompleteHouseholdsCount}
            sub="Missing registered members"
            icon={<AlertTriangle className="w-5 h-5 text-amber-600" />}
            highlight={incompleteHouseholdsCount > 0}
          />
        </div>

        {/* Search & Filters (Purok + Household Type) */}
        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-6 relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search HH-LAM ID, Head of Household, or member name..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                />
              </div>

              <div className="md:col-span-3">
                <select
                  value={selectedPurok}
                  onChange={(e) => setSelectedPurok(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white font-medium"
                >
                  {PUROK_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value={selectedType}
                  onChange={(e) => setSelectedType(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white font-medium"
                >
                  <option value="All Types">All Household Types</option>
                  {HOUSEHOLD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Household List */}
          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading household registry...</div>
          ) : filteredHouseholds.length === 0 ? (
            <div className="p-10 text-center text-sm text-gray-500">
              No households match the selected Purok, classification, or search filter.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filteredHouseholds.map((hh) => {
                const isExpanded = expandedCode === hh.householdCode
                const isComplete = hh.members.length >= hh.declaredTotal
                const missingCount = Math.max(0, hh.declaredTotal - hh.members.length)

                return (
                  <div key={hh.householdCode} className="p-5 hover:bg-gray-50/70 transition">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      {/* Left Info */}
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/15">
                            {hh.householdCode}
                          </span>

                          <h3 className="text-base font-bold text-gray-900">
                            Head: {hh.headName}
                          </h3>

                          {/* 6. Household Verification Badge */}
                          {hh.isVerified ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-green-100 text-green-800">
                              <CheckCircle2 className="w-3 h-3" /> Verified Household
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900">
                              Pending Verification
                            </span>
                          )}

                          {/* 3. Household Type Badge */}
                          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-700">
                            {hh.householdType}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-gray-400" />
                            <strong>{hh.purok}</strong> • {hh.address}
                          </span>

                          {hh.assistancePrograms.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              • Assistance: {hh.assistancePrograms.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Right Status & 11. Household Actions */}
                      <div className="flex flex-wrap items-center gap-3">
                        {/* 2. Household Completeness Status */}
                        <div className="text-right mr-1">
                          <p className="text-xs font-bold text-gray-800">
                            {hh.members.length} Registered / {hh.declaredTotal} Declared
                          </p>
                          {isComplete ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-green-700">
                              <CheckCircle2 className="w-3 h-3" /> Complete
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                              <AlertTriangle className="w-3 h-3" /> Missing {missingCount}{' '}
                              {missingCount === 1 ? 'Member' : 'Members'}
                            </span>
                          )}
                        </div>

                        {/* Expand Members Dropdown */}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCode(isExpanded ? null : hh.householdCode)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
                        >
                          Members ({hh.members.length})
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {/* View Household Details */}
                        <button
                          type="button"
                          onClick={() => openHouseholdDrawer(hh, 'view')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0A3A2A] text-white text-xs font-bold hover:bg-[#155A43]"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>

                        {/* Edit Household */}
                        <button
                          type="button"
                          onClick={() => openHouseholdDrawer(hh, 'edit')}
                          title="Edit Household"
                          className="p-1.5 rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* 4. Expanded Members Roster */}
                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-gray-100 space-y-2">
                        <p className="text-xs font-bold text-gray-500 uppercase">
                          Household Head: <span className="text-gray-900">{hh.headName}</span>
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {hh.members.map((m, idx) => {
                            const memberVerified =
                              m.verification_status?.toLowerCase() === 'verified'
                            const rel =
                              m.household_relationship ||
                              (idx === 0 ||
                              (m.fullname || '').toLowerCase() === hh.headName.toLowerCase()
                                ? 'Head'
                                : 'Member')

                            return (
                              <div
                                key={m.id}
                                className="p-3 rounded-xl bg-white border border-gray-200 flex items-center justify-between text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-bold text-gray-900 truncate flex items-center gap-1.5">
                                    <span>{memberVerified ? '✅' : '🟡'}</span>
                                    <span>{m.fullname || 'Unnamed Resident'}</span>
                                  </p>
                                  <p className="text-gray-500 mt-0.5">
                                    {rel} • {m.category || 'Regular Resident'}
                                  </p>
                                </div>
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
        </div>
      </div>

      {/* 8, 9, 10, 11, 12. HOUSEHOLD DETAILS & EDIT DRAWER */}
      {activeHousehold && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-end z-50">
          <div className="bg-white h-full w-full max-w-2xl shadow-2xl overflow-y-auto flex flex-col">
            {/* Drawer Header */}
            <div className="p-6 bg-[#0A3A2A] text-white flex justify-between items-center sticky top-0 z-10">
              <div>
                <p className="text-xs font-mono text-emerald-200">
                  {activeHousehold.householdCode}
                </p>
                <h2 className="text-xl font-bold">
                  {drawerMode === 'edit' ? 'Edit Household Record' : 'Household Details'}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {drawerMode === 'view' ? (
                  <button
                    type="button"
                    onClick={() => setDrawerMode('edit')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDrawerMode('view')}
                    className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    Cancel
                  </button>
                )}
                <button onClick={() => setActiveHousehold(null)}>
                  <X className="w-6 h-6" />
                </button>
              </div>
            </div>

            {drawerMode === 'edit' ? (
              <form onSubmit={handleSaveHouseholdEdit} className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Household ID (HH-LAM-...)
                    </label>
                    <input
                      type="text"
                      required
                      value={editState.householdCode}
                      onChange={(e) =>
                        setEditState({ ...editState, householdCode: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm font-mono text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Head of Household
                    </label>
                    <input
                      type="text"
                      required
                      value={editState.headName}
                      onChange={(e) =>
                        setEditState({
                          ...editState,
                          headName: e.target.value.replace(/[0-9]/g, ''),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Purok / Zone
                    </label>
                    <select
                      value={editState.purok}
                      onChange={(e) => setEditState({ ...editState, purok: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white"
                    >
                      {PUROK_OPTIONS.filter((p) => p !== 'All Puroks').map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Declared Total Members
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={editState.declaredTotal}
                      onChange={(e) =>
                        setEditState({
                          ...editState,
                          declaredTotal: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Complete Address
                    </label>
                    <input
                      type="text"
                      value={editState.address}
                      onChange={(e) => setEditState({ ...editState, address: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                      Household Classification (Social Welfare)
                    </label>
                    <select
                      value={editState.householdType}
                      onChange={(e) =>
                        setEditState({ ...editState, householdType: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 bg-white"
                    >
                      {HOUSEHOLD_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* 9. Social Assistance Programs */}
                <div className="border-t pt-4">
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-2">
                    Receiving Government / Barangay Assistance
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ASSISTANCE_OPTIONS.map((prog) => {
                      const checked = editState.assistancePrograms.includes(prog)
                      return (
                        <label
                          key={prog}
                          className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                            checked
                              ? 'bg-[#E8F5F1] border-[#0A3A2A] text-[#0A3A2A]'
                              : 'bg-white border-gray-200 text-gray-700'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAssistanceProgram(prog)}
                            className="accent-[#0A3A2A]"
                          />
                          {prog}
                        </label>
                      )
                    })}
                  </div>
                </div>

                {/* 10. Member Relationships */}
                <div className="border-t pt-4 space-y-2.5">
                  <label className="block text-xs font-bold text-gray-700 uppercase">
                    Family Relationships
                  </label>
                  {activeHousehold.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200"
                    >
                      <span className="text-xs font-bold text-gray-900">
                        {m.fullname || 'Unnamed'}
                      </span>
                      <select
                        value={editState.memberRelationships[m.id] || 'Relative'}
                        onChange={(e) =>
                          setEditState({
                            ...editState,
                            memberRelationships: {
                              ...editState.memberRelationships,
                              [m.id]: e.target.value,
                            },
                          })
                        }
                        className="px-2.5 py-1.5 border border-gray-300 rounded-lg text-xs text-gray-900 bg-white"
                      >
                        {RELATIONSHIP_OPTIONS.map((rel) => (
                          <option key={rel} value={rel}>
                            {rel}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={savingAction}
                  className="w-full bg-[#0A3A2A] text-white py-2.5 rounded-xl font-bold text-sm hover:bg-[#155A43] disabled:opacity-50"
                >
                  {savingAction ? 'Saving Household...' : 'Save Household Changes'}
                </button>
              </form>
            ) : (
              <div className="p-6 space-y-6">
                {/* Action Toolbar */}
                <div className="flex flex-wrap gap-2">
                  {!activeHousehold.isVerified && (
                    <button
                      type="button"
                      disabled={savingAction}
                      onClick={() => handleVerifyHousehold(activeHousehold)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-600 text-white text-xs font-bold hover:bg-green-700 disabled:opacity-50"
                    >
                      <ShieldCheck className="w-4 h-4" /> Verify Household
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleGenerateHouseholdReport(activeHousehold)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F5F1] text-[#0A3A2A] border border-[#0A3A2A]/20 text-xs font-bold hover:bg-[#d5ece4]"
                  >
                    <Printer className="w-4 h-4" /> Generate Household Report
                  </button>
                  <button
                    type="button"
                    disabled={savingAction}
                    onClick={() => handleArchiveHousehold(activeHousehold)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold hover:bg-gray-200 disabled:opacity-50"
                  >
                    <Archive className="w-4 h-4" />
                    {activeHousehold.isArchived ? 'Restore Household' : 'Archive'}
                  </button>
                </div>

                {/* Household Information Grid */}
                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200 grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Household ID</p>
                    <p className="font-mono font-bold text-[#0A3A2A]">
                      {activeHousehold.householdCode}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Status</p>
                    <p className="font-bold text-gray-900">
                      {activeHousehold.isVerified ? '✅ Verified Household' : '🟡 Pending Verification'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">
                      Head of Household
                    </p>
                    <p className="font-bold text-gray-900">{activeHousehold.headName}</p>
                  </div>
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Purok / Zone</p>
                    <p className="font-semibold text-gray-900">{activeHousehold.purok}</p>
                  </div>
                  <div className="col-span-2">
                    <p className="text-[11px] font-bold text-gray-400 uppercase">Address</p>
                    <p className="text-gray-800">{activeHousehold.address}</p>
                  </div>
                </div>

                {/* 9. Indigent & Social Welfare Monitoring */}
                <div className="bg-[#E8F5F1]/60 p-4 rounded-2xl border border-[#0A3A2A]/15 space-y-2">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[#0A3A2A] uppercase">
                      Household Classification
                    </p>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#0A3A2A] text-white">
                      {activeHousehold.householdType}
                    </span>
                  </div>
                  <div className="text-xs text-gray-700">
                    <span className="font-semibold">Receiving Assistance: </span>
                    {activeHousehold.assistancePrograms.length > 0
                      ? activeHousehold.assistancePrograms.join(' • ')
                      : 'None recorded (Click Edit to assign 4Ps / Senior / Barangay Assistance)'}
                  </div>
                </div>

                {/* 8. Demographics Breakdown */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">
                    Household Demographics
                  </h3>
                  {(() => {
                    let seniors = 0
                    let pwd = 0
                    let children = 0
                    let adults = 0

                    activeHousehold.members.forEach((m) => {
                      const age = calculateAge(m.birthday)
                      if (m.category === 'Senior Citizen' || (age !== null && age >= 60)) {
                        seniors++
                      } else if (age !== null && age < 18) {
                        children++
                      } else {
                        adults++
                      }
                      if (m.category === 'PWD') pwd++
                    })

                    return (
                      <div className="grid grid-cols-4 gap-2 text-center">
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                          <p className="text-lg font-bold text-gray-900">{seniors}</p>
                          <p className="text-[11px] text-gray-500">Seniors</p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                          <p className="text-lg font-bold text-gray-900">{pwd}</p>
                          <p className="text-[11px] text-gray-500">PWD</p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                          <p className="text-lg font-bold text-gray-900">{children}</p>
                          <p className="text-[11px] text-gray-500">Children</p>
                        </div>
                        <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                          <p className="text-lg font-bold text-gray-900">{adults}</p>
                          <p className="text-[11px] text-gray-500">Adults</p>
                        </div>
                      </div>
                    )
                  })()}
                </div>

                {/* 10. Members & Relationships Table */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 uppercase mb-2">
                    Members ({activeHousehold.members.length} of {activeHousehold.declaredTotal}{' '}
                    Declared)
                  </h3>
                  <div className="border border-gray-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 text-gray-500 uppercase border-b">
                        <tr>
                          <th className="py-2.5 px-3">Name</th>
                          <th className="py-2.5 px-3">Relationship</th>
                          <th className="py-2.5 px-3">Sector</th>
                          <th className="py-2.5 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeHousehold.members.map((m, idx) => (
                          <tr key={m.id} className="border-b border-gray-100 last:border-0">
                            <td className="py-2.5 px-3 font-bold text-gray-900">
                              {m.fullname || 'Unnamed'}
                            </td>
                            <td className="py-2.5 px-3 text-gray-700">
                              {m.household_relationship || (idx === 0 ? 'Head' : 'Relative')}
                            </td>
                            <td className="py-2.5 px-3 text-gray-600">
                              {m.category || 'Regular Resident'}
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                  m.verification_status === 'Verified'
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-yellow-100 text-yellow-700'
                                }`}
                              >
                                {m.verification_status || 'Pending'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Documents & Proof of Residence */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 uppercase mb-2 flex items-center gap-1.5">
                    <FileText className="w-3.5 h-3.5" /> Supporting Documents
                  </h3>
                  <div className="space-y-2">
                    {activeHousehold.members.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs"
                      >
                        <span className="font-semibold text-gray-800">
                          {m.fullname || 'Resident'} — Valid ID / Proof of Residence
                        </span>
                        <span
                          className={`font-bold ${
                            m.valid_id_uploaded || m.id_url
                              ? 'text-green-700'
                              : 'text-amber-600'
                          }`}
                        >
                          {m.valid_id_uploaded || m.id_url ? 'Uploaded ✓' : 'Not Uploaded'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 12. Household Audit History */}
                <div>
                  <h3 className="text-xs font-bold text-gray-500 uppercase mb-2 flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" /> Household History
                  </h3>
                  {householdLogs.length === 0 ? (
                    <p className="text-xs text-gray-400 bg-gray-50 p-3 rounded-xl border border-gray-200">
                      No recorded changes yet. Edits and verifications will appear here
                      automatically.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {householdLogs.slice(0, 6).map((log) => (
                        <div
                          key={log.id}
                          className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs"
                        >
                          <div>
                            <p className="font-bold text-gray-900">{log.action}</p>
                            <p className="text-gray-600">{log.details}</p>
                          </div>
                          <span className="text-[11px] font-mono text-gray-400 whitespace-nowrap">
                            {new Date(log.created_at).toLocaleDateString()}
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

function AnalyticsCard({
  label,
  value,
  sub,
  icon,
  highlight = false,
}: {
  label: string
  value: string | number
  sub: string
  icon: React.ReactNode
  highlight?: boolean
}) {
  return (
    <div
      className={`p-5 rounded-2xl border shadow-xs space-y-1.5 ${
        highlight ? 'bg-amber-50/60 border-amber-200' : 'bg-white border-gray-200'
      }`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-500 uppercase">{label}</span>
        <div className="p-2 bg-gray-50 rounded-xl">{icon}</div>
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{sub}</p>
    </div>
  )
}