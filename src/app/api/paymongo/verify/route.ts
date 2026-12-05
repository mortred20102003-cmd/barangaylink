import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { referenceNumbers } = await req.json()
    const secretKey = process.env.PAYMONGO_SECRET_KEY

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const { data: requests } = await supabase
      .from('document_requests')
      .select('*')
      .in('reference_number', referenceNumbers)

    if (!requests || requests.length === 0) {
      return NextResponse.json({ error: 'Requests not found.' }, { status: 404 })
    }

    // Already verified
    if (requests.every((r) => r.payment_status === 'Paid')) {
      return NextResponse.json({ paid: true, requests })
    }

    const sessionId = requests.find((r) => r.paymongo_session_id)?.paymongo_session_id
    if (!sessionId || !secretKey) {
      return NextResponse.json({ paid: false, requests })
    }

    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`
    const pmRes = await fetch(`https://api.paymongo.com/v1/checkout_sessions/${sessionId}`, {
      headers: { accept: 'application/json', authorization: authHeader },
      cache: 'no-store',
    })

    const pmData = await pmRes.json()
    const payments = pmData?.data?.attributes?.payments || []
    const paidPayment = payments.find((p: any) => p.attributes?.status === 'paid')

    if (!paidPayment) {
      return NextResponse.json({ paid: false, requests })
    }

    const method =
      paidPayment.attributes?.source?.type ||
      pmData?.data?.attributes?.payment_method_used ||
      'gcash'
    const orNumber = `OR-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`
    const paidAt = new Date().toISOString()

    await supabase
      .from('document_requests')
      .update({
        payment_status: 'Paid',
        payment_method: method,
        or_number: orNumber,
        paid_at: paidAt,
      })
      .in('reference_number', referenceNumbers)

    // Log audit entry for Barangay Treasurer
    await supabase.from('audit_logs').insert({
      action: `Online payment received via ${method.toUpperCase()} (${orNumber})`,
      user_name: 'PayMongo Gateway',
      reference_number: referenceNumbers.join(', '),
    })

    const { data: updated } = await supabase
      .from('document_requests')
      .select('*')
      .in('reference_number', referenceNumbers)

    return NextResponse.json({ paid: true, requests: updated || requests })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}