'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import {
  Shield,
  Search,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
  Crown,
  Wallet,
  FileText,
  UserCog,
  User,
} from 'lucide-react'

interface SystemUser {
  id: string
  email: string
  full_name?: string
  role: string
  verification_status?: string
  created_at?: string
}

const ROLE_OPTIONS = [
  { value: 'resident', label: 'Resident' },
  { value: 'staff', label: 'Barangay Staff' },
  { value: 'secretary', label: 'Secretary' },
  { value: 'treasurer', label: 'Barangay Treasurer' },
  { value: 'captain', label: 'Barangay Captain' },
]

function normalizeRole(rawRole?: string, email?: string): string {
  if (email?.toLowerCase() === 'mchaeldeleon@gmail.com') return 'captain'
  const r = (rawRole || 'resident').toLowerCase().trim()
  if (r.includes('captain') || r === 'super_admin' || r === 'admin') return 'captain'
  if (r.includes('treasurer')) return 'treasurer'
  if (r.includes('secretary')) return 'secretary'
  if (r.includes('staff')) return 'staff'
  return 'resident'
}

export default function UserRolesPage() {
  const [users, setUsers] = useState<SystemUser[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('ALL')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [adminName, setAdminName] = useState('Barangay Captain')
  const [adminId, setAdminId] = useState<string>('')
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  const fetchUsers = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (user) {
      setAdminId(user.id)
      const { data: me } = await supabase
        .from('profiles')
        .select('full_name')
        .eq('id', user.id)
        .single()
      if (me?.full_name) setAdminName(me.full_name)
    }

    const { data, error } = await supabase.from('profiles').select('*')

    if (!error && data) {
      const mapped: SystemUser[] = data.map((u: any) => ({
        id: u.id,
        email: u.email || 'No email',
        full_name: u.full_name || u.fullname || '',
        role: normalizeRole(u.role, u.email),
        verification_status: u.verification_status || 'Pending',
        created_at: u.created_at,
      }))

      // Sort: Captain first, then Treasurer, Secretary, Staff, then Residents
      const order: Record<string, number> = {
        captain: 1,
        treasurer: 2,
        secretary: 3,
        staff: 4,
        resident: 5,
      }
      mapped.sort((a, b) => (order[a.role] || 9) - (order[b.role] || 9))
      setUsers(mapped)
    }

    setLoading(false)
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const handleRoleChange = async (targetUser: SystemUser, newRole: string) => {
    if (updatingId || newRole === targetUser.role) return

    const isVerified = (targetUser.verification_status || '').toLowerCase() === 'verified'
    if (newRole !== 'resident' && !isVerified) {
      alert('Only Verified residents can be promoted to Staff, Secretary, Treasurer, or Captain.')
      return
    }

    if (targetUser.email.toLowerCase() === 'mchaeldeleon@gmail.com' && newRole !== 'captain') {
      alert('The primary Barangay Captain account cannot be demoted.')
      return
    }

    setUpdatingId(targetUser.id)

    const { error } = await supabase
      .from('profiles')
      .update({ role: newRole })
      .eq('id', targetUser.id)

    if (error) {
      alert('Failed to update role: ' + error.message)
      setUpdatingId(null)
      return
    }

    const newLabel = ROLE_OPTIONS.find((r) => r.value === newRole)?.label || newRole
    const oldLabel = ROLE_OPTIONS.find((r) => r.value === targetUser.role)?.label || targetUser.role

    // Record in role_audit_logs (ignore if schema columns differ)
    await supabase.from('role_audit_logs').insert({
      user_id: targetUser.id,
      target_email: targetUser.email,
      old_role: oldLabel,
      new_role: newLabel,
      changed_by: adminName,
    })

    // Notify the user of their new role permissions
    await supabase.from('notifications').insert({
      user_id: targetUser.id,
      title: 'System Role Updated',
      message: `Your Barangay Lamion account role has been updated from ${oldLabel} to ${newLabel}.`,
      is_read: false,
    })

    setToastMsg(`Updated ${targetUser.email} to ${newLabel}`)
    setTimeout(() => setToastMsg(null), 3500)

    setUpdatingId(null)
    fetchUsers()
  }

  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'captain':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900">
            <Crown className="w-3.5 h-3.5 text-amber-600" /> Barangay Captain
          </span>
        )
      case 'treasurer':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800">
            <Wallet className="w-3.5 h-3.5 text-purple-600" /> Barangay Treasurer
          </span>
        )
      case 'secretary':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800">
            <FileText className="w-3.5 h-3.5 text-blue-600" /> Secretary
          </span>
        )
      case 'staff':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
            <UserCog className="w-3.5 h-3.5 text-emerald-600" /> Staff
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 text-gray-700">
            <User className="w-3.5 h-3.5 text-gray-500" /> Resident
          </span>
        )
    }
  }

  const getVerificationBadge = (status?: string) => {
    const s = (status || 'Pending').toLowerCase()
    if (s === 'verified') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#DCFCE7] text-green-800">
          <CheckCircle2 className="w-3 h-3" /> Verified
        </span>
      )
    }
    if (s === 'rejected') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-700">
          <XCircle className="w-3 h-3" /> Rejected
        </span>
      )
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FEF08A] text-amber-900">
        <Clock className="w-3 h-3" /> Pending
      </span>
    )
  }

  const filteredUsers = users.filter((u) => {
    const matchesRole = roleFilter === 'ALL' || u.role === roleFilter
    const q = searchTerm.toLowerCase()
    const matchesSearch =
      !q ||
      u.email.toLowerCase().includes(q) ||
      (u.full_name || '').toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    return matchesRole && matchesSearch
  })

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading system users...</div>
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">User Roles</h1>
          <p className="text-sm text-gray-500">
            Manage permissions and access levels for Barangay Lamion officials and staff.
          </p>
        </div>

        {toastMsg && (
          <div className="inline-flex items-center gap-2 px-4 py-2 bg-[#DCFCE7] text-green-800 border border-green-200 rounded-xl text-xs font-bold shadow-xs">
            <UserCheck className="w-4 h-4" /> {toastMsg}
          </div>
        )}
      </div>

      {/* Main Card */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
        {/* Card Top Toolbar */}
        <div className="p-5 border-b border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-bold text-gray-900 text-base mr-2">
              System Users ({users.length})
            </h2>
            {(['ALL', 'captain', 'treasurer', 'secretary', 'staff', 'resident'] as const).map(
              (tab) => (
                <button
                  key={tab}
                  onClick={() => setRoleFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition capitalize ${
                    roleFilter === tab
                      ? 'bg-[#0A3A2A] text-white'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {tab === 'ALL' ? 'All' : tab}
                </button>
              )
            )}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search user or email..."
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl text-xs text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
            />
          </div>
        </div>

        {/* Users Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50/70 text-[11px] font-bold uppercase text-gray-400">
                <th className="py-3.5 px-6">User</th>
                <th className="py-3.5 px-4">Verification</th>
                <th className="py-3.5 px-4">Current Role</th>
                <th className="py-3.5 px-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {filteredUsers.map((u) => {
                const isVerified = (u.verification_status || '').toLowerCase() === 'verified'
                const isPrimaryCaptain = u.email.toLowerCase() === 'mchaeldeleon@gmail.com'
                const initial = (u.full_name || u.email || 'U').charAt(0).toUpperCase()

                return (
                  <tr key={u.id} className="hover:bg-gray-50/80 transition">
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#E8F5F1] text-[#0A3A2A] font-bold text-xs flex items-center justify-center shrink-0">
                          {initial}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-xs">
                            {u.full_name || u.email}
                          </p>
                          {u.full_name && (
                            <p className="text-[11px] text-gray-400">{u.email}</p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="py-4 px-4">{getVerificationBadge(u.verification_status)}</td>

                    <td className="py-4 px-4">{getRoleBadge(u.role)}</td>

                    <td className="py-4 px-6 text-right">
                      <select
                        value={u.role}
                        disabled={!isVerified || isPrimaryCaptain || updatingId === u.id}
                        onChange={(e) => handleRoleChange(u, e.target.value)}
                        title={
                          !isVerified
                            ? 'Only Verified residents can be assigned staff roles'
                            : isPrimaryCaptain
                            ? 'Primary Barangay Captain account'
                            : 'Change user role'
                        }
                        className="px-3 py-1.5 bg-white border border-gray-300 rounded-xl text-xs font-medium text-gray-800 focus:ring-2 focus:ring-[#0A3A2A] outline-none disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed"
                      >
                        {ROLE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Rule Callout */}
        <div className="px-6 py-3.5 bg-amber-50/80 border-t border-amber-100 flex items-center gap-2 text-xs text-amber-800">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Only <strong>Verified</strong> residents can be promoted to Staff, Secretary, Treasurer,
            or Captain. Go to{' '}
            <Link
              href="/dashboard/admin/verifications"
              className="font-bold underline hover:text-amber-950"
            >
              Verifications
            </Link>{' '}
            to approve pending residents first.
          </span>
        </div>
      </div>
    </div>
  )
}