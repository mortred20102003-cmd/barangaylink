import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export async function POST(req: Request) {
  try {
    const { referenceNumbers, origin } = await req.json()

    if (!Array.isArray(referenceNumbers) || referenceNumbers.length === 0) {
      return NextResponse.json({ error: 'No reference numbers provided.' }, { status: 400 })
    }

    const secretKey = process.env.PAYMONGO_SECRET_KEY
    if (!secretKey) {
      return NextResponse.json(
        { error: 'PAYMONGO_SECRET_KEY is not configured on the server.' },
        { status: 500 }
      )
    }

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const { data: requests, error } = await supabase
      .from('document_requests')
      .select('*')
      .in('reference_number', referenceNumbers)

    if (error || !requests || requests.length === 0) {
      return NextResponse.json({ error: 'Document requests not found.' }, { status: 404 })
    }

    const feeMap: Record<string, number> = {
      'Barangay Clearance': 50,
      'Certificate of Residency': 30,
      'Certificate of Indigency': 0,
      'Business Permit': 500,
    }

    const lineItems = requests
      .map((r) => {
        const phpAmount = r.fee ?? feeMap[r.document_type] ?? 50
        return {
          currency: 'PHP',
          amount: Math.round(phpAmount * 100), // PayMongo expects centavos
          name: `${r.document_type} (${r.reference_number})`,
          quantity: 1,
        }
      })
      .filter((item) => item.amount > 0)

    if (lineItems.length === 0) {
      return NextResponse.json({ error: 'No payable fees for selected items.' }, { status: 400 })
    }

    const primaryRef = referenceNumbers[0]
    const refsQuery = encodeURIComponent(referenceNumbers.join(','))
    const baseUrl = origin || 'http://localhost:3000'
    const authHeader = `Basic ${Buffer.from(`${secretKey}:`).toString('base64')}`

    const pmResponse = await fetch('https://api.paymongo.com/v1/checkout_sessions', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        authorization: authHeader,
      },
      body: JSON.stringify({
        data: {
          attributes: {
            send_email_receipt: true,
            show_description: true,
            show_line_items: true,
            description: `LamionLink Barangay Fee Payment (${referenceNumbers.join(', ')})`,
            line_items: lineItems,
            payment_method_types: ['gcash', 'paymaya', 'card'],
            reference_number: primaryRef,
            success_url: `${baseUrl}/dashboard/requests/receipt/${primaryRef}?refs=${refsQuery}`,
            cancel_url: `${baseUrl}/dashboard/requests?payment=cancelled`,
          },
        },
      }),
    })

    const pmData = await pmResponse.json()

    if (!pmResponse.ok) {
      const msg = pmData?.errors?.[0]?.detail || 'Failed to create PayMongo checkout session.'
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    const sessionId = pmData.data.id
    const checkoutUrl = pmData.data.attributes.checkout_url

    await supabase
      .from('document_requests')
      .update({ paymongo_session_id: sessionId })
      .in('reference_number', referenceNumbers)

    return NextResponse.json({ checkoutUrl, sessionId })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}