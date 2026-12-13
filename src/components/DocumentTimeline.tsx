'use client'

import { Check, Clock, FileCheck2, PackageCheck, XCircle } from 'lucide-react'

interface DocumentTimelineProps {
  status: string
  dateRequested?: string | null
  updatedAt?: string | null
  remarks?: string | null
}

const STEPS = [
  {
    key: 'Pending',
    label: 'Submitted',
    desc: 'Request logged & queued',
    icon: Clock,
  },
  {
    key: 'Approved',
    label: 'Approved',
    desc: 'Verified by Barangay Staff',
    icon: FileCheck2,
  },
  {
    key: 'Ready for Pickup',
    label: 'Ready for Pickup',
    desc: 'Signed & sealed at Hall',
    icon: PackageCheck,
  },
  {
    key: 'Released',
    label: 'Released',
    desc: 'Document claimed / issued',
    icon: Check,
  },
]

function getStepIndex(status: string): number {
  const normalized = (status || 'Pending').toLowerCase().trim()
  if (normalized === 'released') return 3
  if (normalized === 'ready for pickup' || normalized === 'ready pickup') return 2
  if (normalized === 'approved') return 1
  return 0
}

export default function DocumentTimeline({
  status,
  dateRequested,
  updatedAt,
  remarks,
}: DocumentTimelineProps) {
  const isRejected = (status || '').toLowerCase().trim() === 'rejected'
  const currentStep = getStepIndex(status)

  if (isRejected) {
    return (
      <div className="mt-3 p-3.5 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3">
        <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
        <div className="text-xs">
          <p className="font-bold text-red-900">Request Rejected</p>
          <p className="text-red-700 mt-0.5">
            {remarks || 'Please review your requirements or contact Barangay Lamion staff.'}
          </p>
          {dateRequested && (
            <p className="text-red-500 font-mono mt-1">
              Submitted: {new Date(dateRequested).toLocaleDateString()}
            </p>
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="mt-4 pt-4 border-t border-gray-100">
      <div className="grid grid-cols-4 gap-2 relative">
        {STEPS.map((step, index) => {
          const Icon = step.icon
          const isCompleted = index < currentStep
          const isCurrent = index === currentStep

          return (
            <div key={step.key} className="flex flex-col items-center text-center relative">
              {index < STEPS.length - 1 && (
                <div
                  className={`hidden sm:block absolute top-4 left-1/2 w-full h-0.5 -z-0 ${
                    index < currentStep ? 'bg-[#0A3A2A]' : 'bg-gray-200'
                  }`}
                />
              )}

              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center z-10 border-2 transition-colors ${
                  isCompleted
                    ? 'bg-[#0A3A2A] border-[#0A3A2A] text-white'
                    : isCurrent
                    ? 'bg-[#E8F5F1] border-[#0A3A2A] text-[#0A3A2A]'
                    : 'bg-white border-gray-200 text-gray-400'
                }`}
              >
                {isCompleted ? <Check className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
              </div>

              <p
                className={`mt-1.5 text-xs font-bold ${
                  isCompleted || isCurrent ? 'text-gray-900' : 'text-gray-400'
                }`}
              >
                {step.label}
              </p>
              <p className="text-[11px] text-gray-500 hidden sm:block leading-tight mt-0.5">
                {index === 0 && dateRequested
                  ? new Date(dateRequested).toLocaleDateString()
                  : isCurrent && updatedAt
                  ? new Date(updatedAt).toLocaleDateString()
                  : step.desc}
              </p>
            </div>
          )
        })}
      </div>
    </div>
  )
}