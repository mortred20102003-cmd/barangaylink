'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import { Home, Search, Users, MapPin, ChevronDown, ChevronUp } from 'lucide-react'

interface HouseholdGroup {
  householdCode: string
  headName: string
  purok: string
  address: string
  declaredTotal: number
  members: any[]
}

export default function HouseholdManagementPage() {
  const [loading, setLoading] = useState(true)
  const [households, setHouseholds] = useState<HouseholdGroup[]>([])
  const [search, setSearch] = useState('')
  const [expandedCode, setExpandedCode] = useState<string | null>(null)

  useEffect(() => {
    const fetchHouseholds = async () => {
      const { data } = await supabase
        .from('profiles')
        .select('*')
        .eq('role', 'resident')
        .order('fullname', { ascending: true })

      if (data) {
        const map = new Map<string, HouseholdGroup>()

        data.forEach((resident) => {
          const code = (
            resident.household_number ||
            resident.household_id ||
            `HH-UNASSIGNED-${resident.id.slice(0, 4).toUpperCase()}`
          ).trim()

          if (!map.has(code)) {
            map.set(code, {
              householdCode: code,
              headName: resident.household_head || resident.fullname || 'Unassigned Head',
              purok: resident.purok || 'Unassigned',
              address: resident.address || 'Barangay Lamion',
              declaredTotal: Number(resident.household_members) || 1,
              members: [],
            })
          }

          const group = map.get(code)!
          group.members.push(resident)
          if (resident.household_head && group.headName === 'Unassigned Head') {
            group.headName = resident.household_head
          }
          if (Number(resident.household_members) > group.declaredTotal) {
            group.declaredTotal = Number(resident.household_members)
          }
        })

        setHouseholds(Array.from(map.values()))
      }

      setLoading(false)
    }

    fetchHouseholds()
  }, [])

  const filtered = households.filter(
    (h) =>
      h.householdCode.toLowerCase().includes(search.toLowerCase()) ||
      h.headName.toLowerCase().includes(search.toLowerCase()) ||
      h.purok.toLowerCase().includes(search.toLowerCase()) ||
      h.members.some((m) => (m.fullname || '').toLowerCase().includes(search.toLowerCase()))
  )

  return (
    <AdminGuard>
      <div className="max-w-6xl mx-auto space-y-6 pb-16">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2.5">
              <Home className="w-7 h-7 text-[#0A3A2A]" /> Household Registry
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Grouped family units, heads of household, and Purok assignments in Barangay Lamion.
            </p>
          </div>
          <div className="bg-[#E8F5F1] text-[#0A3A2A] px-4 py-2 rounded-xl text-xs font-bold border border-[#0A3A2A]/20">
            Total Households: {households.length}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by Household ID, Head of Household, Purok, or member name..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading households...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-sm text-gray-500">
              No household records match your search.
            </div>
          ) : (
            <div className="divide-y divide-gray-100">
              {filtered.map((hh) => {
                const isExpanded = expandedCode === hh.householdCode
                return (
                  <div key={hh.householdCode} className="p-5 hover:bg-gray-50/60 transition">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-[#E8F5F1] text-[#0A3A2A]">
                            {hh.householdCode}
                          </span>
                          <h3 className="text-base font-bold text-gray-900">
                            Head: {hh.headName}
                          </h3>
                        </div>
                        <p className="text-xs text-gray-500 flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-gray-400" /> {hh.purok} •{' '}
                            {hh.address}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="text-xs font-bold text-gray-800 flex items-center gap-1 justify-end">
                            <Users className="w-3.5 h-3.5 text-[#0A3A2A]" />
                            {hh.members.length} Registered / {hh.declaredTotal} Declared
                          </p>
                          <p className="text-[11px] text-gray-400">Family Members</p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCode(isExpanded ? null : hh.householdCode)
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
                        >
                          {isExpanded ? (
                            <>
                              Hide <ChevronUp className="w-4 h-4" />
                            </>
                          ) : (
                            <>
                              Members <ChevronDown className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-gray-100 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {hh.members.map((m) => (
                          <div
                            key={m.id}
                            className="p-3 rounded-xl bg-white border border-gray-200 flex justify-between items-center text-xs"
                          >
                            <div>
                              <p className="font-bold text-gray-900">
                                {m.fullname || 'Unnamed Resident'}
                              </p>
                              <p className="text-gray-500">
                                {m.civil_status || 'Resident'} • {m.contact || 'No contact'}
                              </p>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                m.verification_status === 'Verified'
                                  ? 'bg-green-100 text-green-700'
                                  : 'bg-yellow-100 text-yellow-700'
                              }`}
                            >
                              {m.verification_status || 'Pending'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  )
}