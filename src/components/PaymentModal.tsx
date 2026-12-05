'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { X, Smartphone, CreditCard, QrCode, ShieldCheck, Loader2 } from 'lucide-react'

interface PaymentModalProps {
  isOpen: boolean
  onClose: () => void
  requests: {
    id: string
    reference_number: string
    document_type: string
    fee?: number
  }[]
  onSuccess: (primaryRef: string, allRefs: string[]) => void
}

const FEE_MAP: Record<string, number> = {
  'Barangay Clearance': 50,
  'Certificate of Residency': 30,
  'Certificate of Indigency': 0,
  'Business Permit': 500,
}

export default function PaymentModal({
  isOpen,
  onClose,
  requests,
  onSuccess,
}: PaymentModalProps) {
  const [method, setMethod] = useState<'GCash' | 'Maya' | 'Card'>('GCash')
  const [accountInput, setAccountInput] = useState('0917 123 4567')
  const [processing, setProcessing] = useState(false)

  if (!isOpen || requests.length === 0) return null

  const totalAmount = requests.reduce(
    (sum, r) => sum + (r.fee ?? FEE_MAP[r.document_type] ?? 50),
    0
  )

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (processing) return
    setProcessing(true)

    const refs = requests.map((r) => r.reference_number)
    const year = new Date().getFullYear()
    const orNumber = `OR-${year}-${Math.floor(100000 + Math.random() * 900000)}`
    const txnRef = `${method.toUpperCase()}-${Date.now().toString().slice(-8)}`
    const paidAt = new Date().toISOString()

    const { error } = await supabase
      .from('document_requests')
      .update({
        payment_status: 'Paid',
        payment_method: method,
        transaction_ref: txnRef,
        or_number: orNumber,
        paid_at: paidAt,
      })
      .in('reference_number', refs)

    if (error) {
      alert('Payment error: ' + error.message)
      setProcessing(false)
      return
    }

    await supabase.from('audit_logs').insert({
      action: `Online payment of ₱${totalAmount.toFixed(2)} via ${method} (${orNumber})`,
      user_name: 'LamionLink E-Payment',
      reference_number: refs.join(', '),
    })

    setProcessing(false)
    onSuccess(refs[0], refs)
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
        {/* Header */}
        <div className="bg-[#0A3A2A] text-white p-5 flex items-center justify-between">
          <div>
            <p className="text-xs text-emerald-200 uppercase tracking-wider font-semibold">
              LamionLink E-Payment Gateway
            </p>
            <h2 className="text-lg font-bold">Pay Barangay Document Fee</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#155A43] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirmPayment} className="p-6 space-y-5">
          {/* Amount Summary */}
          <div className="bg-[#E8F5F1] rounded-xl p-4 flex items-center justify-between border border-[#0A3A2A]/15">
            <div>
              <p className="text-xs text-gray-600 font-medium">
                {requests.length} Document{requests.length > 1 ? 's' : ''}
              </p>
              <p className="text-xs font-mono text-gray-500 mt-0.5">
                {requests.map((r) => r.reference_number).join(', ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-gray-500">Total Due</p>
              <p className="text-2xl font-extrabold text-[#0A3A2A]">
                ₱{totalAmount.toFixed(2)}
              </p>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="space-y-2">
            <label className="text-xs font-bold text-gray-600 uppercase">
              Select Payment Channel
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 'GCash', label: 'GCash', icon: Smartphone, color: 'text-blue-600' },
                { id: 'Maya', label: 'Maya', icon: QrCode, color: 'text-emerald-600' },
                { id: 'Card', label: 'Card', icon: CreditCard, color: 'text-purple-600' },
              ].map((item) => {
                const selected = method === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMethod(item.id as 'GCash' | 'Maya' | 'Card')
                      setAccountInput(
                        item.id === 'Card' ? '4242 •••• •••• 4242' : '0917 123 4567'
                      )
                    }}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center gap-1.5 ${
                      selected
                        ? 'border-[#0A3A2A] bg-[#E8F5F1]/70 ring-2 ring-[#0A3A2A]/20'
                        : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <item.icon className={`w-5 h-5 ${item.color}`} />
                    <span className="text-xs font-bold text-gray-900">{item.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Account / Mobile Input */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-gray-600 uppercase">
              {method === 'Card' ? 'Card Number' : `${method} Mobile Number`}
            </label>
            <input
              required
              value={accountInput}
              onChange={(e) => setAccountInput(e.target.value)}
              placeholder={method === 'Card' ? '4242 •••• •••• 4242' : '09XX XXX XXXX'}
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm font-mono text-gray-900 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-500 bg-gray-50 p-3 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-[#0A3A2A] shrink-0" />
            <span>
              Generates an official QR-coded electronic receipt verified by Barangay Lamion Treasury.
            </span>
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full py-3 bg-[#0A3A2A] text-white font-bold rounded-xl hover:bg-[#155A43] transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Processing {method} Payment...
              </>
            ) : (
              `Confirm & Pay ₱${totalAmount.toFixed(2)}`
            )}
          </button>
        </form>
      </div>
    </div>
  )
}