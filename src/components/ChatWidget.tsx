'use client'

import { useState, useEffect, useRef } from 'react'
import { supabase } from '../lib/supabase'
import { Send, MessageSquare, X } from 'lucide-react'

export default function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<any[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [adminId, setAdminId] = useState<string | null>(null)
  const [hasUnread, setHasUnread] = useState(false)
  const [isAdminUser, setIsAdminUser] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let isCancelled = false
    let channel: ReturnType<typeof supabase.channel> | null = null

    const setup = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user || isCancelled) return
      setCurrentUser(user)

      // Check if current user is staff/admin (admins use /dashboard/admin/messages)
      const { data: myProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      if (isCancelled) return

      const role = (myProfile?.role || '').toLowerCase()
      if (
        ['super_admin', 'captain', 'admin', 'staff', 'secretary'].includes(role) ||
        user.email === 'mchaeldeleon@gmail.com'
      ) {
        setIsAdminUser(true)
        return
      }

      // Find the Captain or first available staff/admin
  // Always route resident messages to the Barangay Captain first
      let { data: admin } = await supabase
        .from('profiles')
        .select('id, fullname, email')
        .eq('email', 'mchaeldeleon@gmail.com')
        .maybeSingle()

      if (!admin) {
        const { data: fallbackAdmin } = await supabase
          .from('profiles')
          .select('id, fullname, email')
          .in('role', ['captain', 'super_admin', 'admin', 'staff'])
          .limit(1)
          .maybeSingle()
        admin = fallbackAdmin
      }

      if (!admin || isCancelled) return
      setAdminId(admin.id)

      // Load existing conversation
      const { data } = await supabase
        .from('messages')
        .select('*')
        .or(
          `and(sender_id.eq.${user.id},receiver_id.eq.${admin.id}),and(sender_id.eq.${admin.id},receiver_id.eq.${user.id})`
        )
        .order('created_at', { ascending: true })

      if (isCancelled) return

      if (data) {
        setMessages(data)
        if (data.some((m) => m.receiver_id === user.id && m.is_read === false)) {
          setHasUnread(true)
        }
      }

      // Use a unique channel topic per mount so React Strict Mode remounts never reuse a subscribed channel
      const topic = `chat_widget_${user.id}_${Date.now()}`
      channel = supabase
        .channel(topic)
        .on(
          'postgres_changes',
          { event: 'INSERT', schema: 'public', table: 'messages' },
          (payload: any) => {
            const msg = payload.new
            const belongsToThread =
              (msg.sender_id === user.id && msg.receiver_id === admin!.id) ||
              (msg.sender_id === admin!.id && msg.receiver_id === user.id)

            if (!belongsToThread) return

            setMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev
              return [...prev, msg]
            })

            if (msg.receiver_id === user.id) {
              setHasUnread(true)
            }
          }
        )
        .subscribe()
    }

    setup()

    return () => {
      isCancelled = true
      if (channel) {
        supabase.removeChannel(channel)
      }
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      setHasUnread(false)
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen])

  const sendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newMessage.trim() || !currentUser || !adminId) return

    const messageText = newMessage.trim()
    setNewMessage('')

    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: currentUser.id,
        receiver_id: adminId,
        content: messageText,
        is_read: false,
      })
      .select()
      .single()

    if (error) {
      alert('Error sending: ' + error.message)
      setNewMessage(messageText)
    } else if (data) {
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
    }
  }

  // Hide widget for staff/admin accounts (they have the full inbox in Sidebar)
  if (!currentUser || isAdminUser) return null

  return (
    <div className="fixed bottom-6 right-6 z-[9999]">
      {isOpen && (
        <div className="bg-white w-[350px] max-w-[calc(100vw-2rem)] h-[480px] mb-4 rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden">
          <div className="bg-[#0A3A2A] text-white p-4 flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
              <div>
                <h2 className="font-bold text-sm">Barangay Support</h2>
                <p className="text-[11px] text-teal-100">Online • Usually replies quickly</p>
              </div>
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-white hover:bg-[#155A43] p-1.5 rounded-lg transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50">
            {messages.length === 0 ? (
              <div className="text-center text-gray-400 text-sm mt-12 space-y-1">
                <p className="font-medium text-gray-500">Need help with a request?</p>
                <p className="text-xs">Send a message to Barangay Staff below.</p>
              </div>
            ) : (
              messages.map((msg) => {
                const isMe = msg.sender_id === currentUser?.id
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm ${
                        isMe
                          ? 'bg-[#0A3A2A] text-white rounded-br-none'
                          : 'bg-white border border-gray-200 text-gray-800 rounded-bl-none shadow-sm'
                      }`}
                    >
                      {msg.content}
                    </div>
                    {msg.created_at && (
                      <span className="text-[10px] text-gray-400 mt-1 px-1">
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                )
              })
            )}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={sendMessage} className="p-3 bg-white border-t border-gray-200 flex gap-2">
            <input
              type="text"
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder={adminId ? 'Type a message...' : 'Support unavailable'}
              disabled={!adminId}
              className="flex-1 px-3.5 py-2 bg-gray-50 border border-gray-300 rounded-full text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-[#0A3A2A]"
            />
            <button
              type="submit"
              disabled={!adminId || !newMessage.trim()}
              className="bg-[#0A3A2A] text-white p-2.5 rounded-full hover:bg-[#155A43] transition-colors disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Open Barangay Support Chat"
        className="relative bg-[#0A3A2A] text-white p-4 rounded-full shadow-2xl hover:bg-[#155A43] transition-transform transform hover:scale-105 flex items-center justify-center"
      >
        <MessageSquare className="w-6 h-6" />
        {hasUnread && !isOpen && (
          <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-red-500 border-2 border-white rounded-full" />
        )}
      </button>
    </div>
  )
}