import { Suspense } from 'react'
import ReceiptClient from './ReceiptClient'

export const instant = false

export default async function EReceiptPage({
  params,
}: {
  params: Promise<{ ref: string }>
}) {
  const { ref } = await params

  return (
    <Suspense fallback={<div className="p-12 text-center text-gray-500">Loading electronic receipt...</div>}>
      <ReceiptClient referenceNumber={ref} />
    </Suspense>
  )
}