'use client'

import AdminGuard from '@/components/AdminGuard'
import MessagesPage from '../../messages/page'

export default function AdminMessagesPage() {
  return (
    <AdminGuard>
      <MessagesPage />
    </AdminGuard>
  )
}