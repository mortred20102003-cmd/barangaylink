'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import {
  History,
  Search,
  ShieldAlert,
  RefreshCw,
  Info,
  AlertTriangle,
  OctagonAlert,
} from 'lucide-react'

type SeverityLevel = 'INFO' | 'WARNING' | 'CRITICAL'

function resolveSeverity(log: any): SeverityLevel {
  const raw = (log.severity || '').toUpperCase().trim()
  if (raw === 'INFO' || raw === 'WARNING' || raw === 'CRITICAL') {
    return raw
  }
  const action = (log.action || '').toLowerCase()
  if (action.includes('delete') || action.includes('reject') || action.includes('archive')) {
    return 'CRITICAL'
  }
  if (action.includes('role') || action.includes('update') || action.includes('override')) {
    return 'WARNING'
  }
  return 'INFO'
}

export default function AuditTrailPage() {
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [levelFilter, setLevelFilter] = useState<'ALL' | SeverityLevel>('ALL')

  const fetchLogs = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(150)
    if (data) setLogs(data)
    setLoading(false)
  }

  useEffect(() => {
    fetchLogs()
  }, [])

  const enrichedLogs = logs.map((log) => ({
    ...log,
    resolvedSeverity: resolveSeverity(log),
  }))

  const counts = {
    ALL: enrichedLogs.length,
    INFO: enrichedLogs.filter((l) => l.resolvedSeverity === 'INFO').length,
    WARNING: enrichedLogs.filter((l) => l.resolvedSeverity === 'WARNING').length,
    CRITICAL: enrichedLogs.filter((l) => l.resolvedSeverity === 'CRITICAL').length,
  }

  const filtered = enrichedLogs.filter((log) => {
    if (levelFilter !== 'ALL' && log.resolvedSeverity !== levelFilter) return false

    const q = search.toLowerCase().trim()
    if (!q) return true

    return (
      (log.actor_name || '').toLowerCase().includes(q) ||
      (log.action || '').toLowerCase().includes(q) ||
      (log.details || '').toLowerCase().includes(q) ||
      log.resolvedSeverity.toLowerCase().includes(q)
    )
  })

  return (
    <AdminGuard>
      <div className="max-w-6xl mx-auto space-y-6 pb-16">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2.5">
              <History className="w-7 h-7 text-[#0A3A2A]" /> System Audit Trail
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Immutable activity log tracking verification approvals, record edits, role changes,
              and deletions.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh Logs
          </button>
        </div>

        {/* Severity Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLevelFilter('ALL')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              levelFilter === 'ALL'
                ? 'bg-[#0A3A2A] text-white'
                : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            All Events ({counts.ALL})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('INFO')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              levelFilter === 'INFO'
                ? 'bg-blue-600 text-white'
                : 'bg-blue-50 text-blue-800 border border-blue-200 hover:bg-blue-100'
            }`}
          >
            <Info className="w-3.5 h-3.5" /> INFO ({counts.INFO})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('WARNING')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              levelFilter === 'WARNING'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" /> WARNING ({counts.WARNING})
          </button>
          <button
            type="button"
            onClick={() => setLevelFilter('CRITICAL')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
              levelFilter === 'CRITICAL'
                ? 'bg-red-600 text-white'
                : 'bg-red-50 text-red-800 border border-red-200 hover:bg-red-100'
            }`}
          >
            <OctagonAlert className="w-3.5 h-3.5" /> CRITICAL ({counts.CRITICAL})
          </button>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter logs by staff/resident name, action, level, or details..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-xl text-sm text-gray-900"
              />
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-gray-500">Loading audit trail...</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <ShieldAlert className="w-8 h-8 text-gray-400 mx-auto" />
              <p className="text-sm font-semibold text-gray-700">No matching audit entries</p>
              <p className="text-xs text-gray-500">
                Try clearing your filter or perform an action to record a new log entry.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50 text-xs text-gray-500 uppercase border-b">
                  <tr>
                    <th className="px-6 py-3">Timestamp</th>
                    <th className="px-6 py-3">Performed By</th>
                    <th className="px-6 py-3">Action</th>
                    <th className="px-6 py-3">Level</th>
                    <th className="px-6 py-3">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((log) => (
                    <tr key={log.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="px-6 py-3.5 text-xs font-mono text-gray-500 whitespace-nowrap">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-6 py-3.5 font-semibold text-gray-900">
                        {log.actor_name || 'System'}
                      </td>
                      <td className="px-6 py-3.5 font-medium text-gray-800">{log.action}</td>
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <SeverityBadge level={log.resolvedSeverity} />
                      </td>
                      <td className="px-6 py-3.5 text-xs text-gray-700">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AdminGuard>
  )
}

function SeverityBadge({ level }: { level: SeverityLevel }) {
  if (level === 'CRITICAL') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-red-100 text-red-800 border border-red-200">
        <OctagonAlert className="w-3 h-3" /> CRITICAL
      </span>
    )
  }
  if (level === 'WARNING') {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-200">
        <AlertTriangle className="w-3 h-3" /> WARNING
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
      <Info className="w-3 h-3" /> INFO
    </span>
  )
}