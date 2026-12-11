'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'
import AdminGuard from '@/components/AdminGuard'
import {
  BarChart3,
  Download,
  Printer,
  Users,
  FileCheck2,
  Wallet,
  ShieldCheck,
} from 'lucide-react'

export default function AdminReportsPage() {
  const [loading, setLoading] = useState(true)
  const [residents, setResidents] = useState<any[]>([])
  const [requests, setRequests] = useState<any[]>([])
  const [selectedMonth, setSelectedMonth] = useState('ALL')

  useEffect(() => {
    const loadReportData = async () => {
      const [{ data: resData }, { data: reqData }] = await Promise.all([
        supabase.from('profiles').select('*').eq('role', 'resident'),
        supabase.from('document_requests').select('*').order('date_requested', { ascending: false }),
      ])
      if (resData) setResidents(resData)
      if (reqData) setRequests(reqData)
      setLoading(false)
    }
    loadReportData()
  }, [])

  const filteredRequests =
    selectedMonth === 'ALL'
      ? requests
      : requests.filter((r) => (r.date_requested || '').startsWith(selectedMonth))

  const verifiedCount = residents.filter(
    (r) => r.verification_status?.toLowerCase() === 'verified'
  ).length
  const pendingCount = residents.filter(
    (r) => (r.verification_status || 'Pending').toLowerCase() === 'pending'
  ).length

  const releasedRequests = filteredRequests.filter((r) =>
    ['Approved', 'Ready for Pickup', 'Released'].includes(r.status)
  )

  const totalRevenue = filteredRequests.reduce((sum, r) => {
    const isPaid =
      r.payment_status?.toLowerCase() === 'paid' ||
      ['Approved', 'Ready for Pickup', 'Released'].includes(r.status)
    return isPaid ? sum + (Number(r.amount || r.fee) || 0) : sum
  }, 0)

  // Group residents by Purok
  const purokBreakdown = residents.reduce<Record<string, number>>((acc, r) => {
    const purok = r.purok || 'Unassigned'
    acc[purok] = (acc[purok] || 0) + 1
    return acc
  }, {})

  // Group requests by Document Type
  const docTypeBreakdown = filteredRequests.reduce<
    Record<string, { total: number; completed: number; pending: number }>
  >((acc, r) => {
    const type = r.document_type || 'Other Document'
    if (!acc[type]) acc[type] = { total: 0, completed: 0, pending: 0 }
    acc[type].total += 1
    if (['Approved', 'Ready for Pickup', 'Released'].includes(r.status)) {
      acc[type].completed += 1
    } else if (r.status === 'Pending') {
      acc[type].pending += 1
    }
    return acc
  }, {})

  const handleExportCSV = () => {
    const rows = [
      ['Reference No', 'Document Type', 'Status', 'Amount (PHP)', 'Date Requested'],
      ...filteredRequests.map((r) => [
        r.reference_number || r.id,
        `"${(r.document_type || '').replace(/"/g, '""')}"`,
        r.status || 'Pending',
        Number(r.amount || r.fee || 0).toFixed(2),
        r.date_requested ? new Date(r.date_requested).toLocaleDateString() : '',
      ]),
    ]
    const csvContent = 'data:text/csv;charset=utf-8,' + rows.map((e) => e.join(',')).join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `barangay-lamion-report-${selectedMonth}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  return (
    <AdminGuard>
      <div className="max-w-6xl mx-auto space-y-6 pb-16">
        {/* Header */}
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-2.5">
              <BarChart3 className="w-7 h-7 text-[#0A3A2A]" /> Barangay Reports & Analytics
            </h1>
            <p className="text-sm text-gray-500 mt-1">
              Official census summary, document issuance statistics, and fee collections for
              Barangay Lamion.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="month"
              value={selectedMonth === 'ALL' ? '' : selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value || 'ALL')}
              className="px-3 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-800 bg-white"
            />
            {selectedMonth !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedMonth('ALL')}
                className="px-3 py-2 rounded-xl text-xs font-bold bg-gray-100 text-gray-700 hover:bg-gray-200"
              >
                All Time
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCSV}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-[#0A3A2A] text-white hover:bg-[#155A43]"
            >
              <Download className="w-4 h-4" /> Export CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
            >
              <Printer className="w-4 h-4" /> Print Report
            </button>
          </div>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">Generating report...</div>
        ) : (
          <>
            {/* KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                icon={<Users className="w-5 h-5 text-[#0A3A2A]" />}
                label="Total Registered Residents"
                value={residents.length}
                sub={`${verifiedCount} Verified • ${pendingCount} Pending`}
              />
              <StatCard
                icon={<ShieldCheck className="w-5 h-5 text-green-600" />}
                label="Verification Rate"
                value={`${
                  residents.length ? Math.round((verifiedCount / residents.length) * 100) : 0
                }%`}
                sub="Identity-verified accounts"
              />
              <StatCard
                icon={<FileCheck2 className="w-5 h-5 text-blue-600" />}
                label="Documents Processed"
                value={releasedRequests.length}
                sub={`Out of ${filteredRequests.length} total requests`}
              />
              <StatCard
                icon={<Wallet className="w-5 h-5 text-amber-600" />}
                label="Total Fees Collected"
                value={`₱${totalRevenue.toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                sub="Clearance & certification fees"
              />
            </div>

            {/* Two Breakdown Tables */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Document Issuance Breakdown */}
              <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-4">
                  Document Issuance Summary
                </h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-gray-50 text-xs text-gray-500 uppercase border-b">
                      <tr>
                        <th className="py-2.5 px-3">Document Type</th>
                        <th className="py-2.5 px-3 text-center">Total</th>
                        <th className="py-2.5 px-3 text-center">Completed</th>
                        <th className="py-2.5 px-3 text-center">Pending</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(docTypeBreakdown).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center text-gray-400 text-xs">
                            No document requests recorded for this period.
                          </td>
                        </tr>
                      ) : (
                        Object.entries(docTypeBreakdown).map(([docType, stats]) => (
                          <tr key={docType} className="border-b border-gray-100 last:border-0">
                            <td className="py-3 px-3 font-semibold text-gray-900">{docType}</td>
                            <td className="py-3 px-3 text-center font-bold text-gray-700">
                              {stats.total}
                            </td>
                            <td className="py-3 px-3 text-center text-green-700 font-semibold">
                              {stats.completed}
                            </td>
                            <td className="py-3 px-3 text-center text-amber-700 font-semibold">
                              {stats.pending}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Population by Purok */}
              <div className="bg-white rounded-2xl border border-gray-200 shadow-xs p-6">
                <h2 className="text-lg font-bold text-gray-900 mb-4">
                  Resident Distribution by Purok
                </h2>
                <div className="space-y-3">
                  {Object.entries(purokBreakdown).length === 0 ? (
                    <p className="text-xs text-gray-400 text-center py-6">
                      No Purok data recorded yet.
                    </p>
                  ) : (
                    Object.entries(purokBreakdown)
                      .sort(([a], [b]) => a.localeCompare(b))
                      .map(([purok, count]) => {
                        const pct = residents.length
                          ? Math.round((count / residents.length) * 100)
                          : 0
                        return (
                          <div key={purok} className="space-y-1">
                            <div className="flex justify-between text-xs font-semibold text-gray-700">
                              <span>{purok}</span>
                              <span>
                                {count} resident{count === 1 ? '' : 's'} ({pct}%)
                              </span>
                            </div>
                            <div className="w-full bg-gray-100 rounded-full h-2.5">
                              <div
                                className="bg-[#0A3A2A] h-2.5 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        )
                      })
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </AdminGuard>
  )
}

function StatCard({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode
  label: string
  value: string | number
  sub: string
}) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-gray-200 shadow-xs space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-bold text-gray-500 uppercase">{label}</span>
        <div className="p-2 bg-gray-50 rounded-xl">{icon}</div>
      </div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-xs text-gray-500">{sub}</p>
    </div>
  )
}