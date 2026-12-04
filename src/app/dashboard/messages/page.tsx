'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import { Send, MessageSquare, Search, User, CheckCheck } from 'lucide-react'

interface Message {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  is_read?: boolean
  created_at: string
}

interface Thread {
  id: string
  fullname?: string
  email?: string
  lastMessage: string
  lastMessageAt?: string
  unreadCount: number
}

// Only Captain (super_admin/captain) and Secretary handle resident support messages
const CHAT_HANDLER_ROLES = ['super_admin', 'captain', 'secretary', 'barangay captain', 'barangay secretary']

export default function MessagesPage() {
  const [userId, setUserId] = useState<string | null>(null)
  const [userRole, setUserRole] = useState('resident')
  const [handlerIds, setHandlerIds] = useState<string[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [newMessage, setNewMessage] = useState('')
  const [threads, setThreads] = useState<Thread[]>([])
  const [activeThread, setActiveThread] = useState<Thread | null>(null)
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  const isChatHandler = CHAT_HANDLER_ROLES.includes(userRole.toLowerCase())

  const loadThreadMessages = useCallback(
    async (otherUserId: string, myId: string, handlerFlag: boolean) => {
      const query = supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true })

      // Handlers (Captain & Secretary) see all messages involving the selected resident;
      // Residents see all messages involving themselves.
      const { data, error } = handlerFlag
        ? await query.or(`sender_id.eq.${otherUserId},receiver_id.eq.${otherUserId}`)
        : await query.or(`sender_id.eq.${myId},receiver_id.eq.${myId}`)

      if (error) {
        console.error('Fetch thread error:', error)
        return
      }

      if (data) {
        setMessages(data)

        const unreadIds = data
          .filter((m) =>
            handlerFlag
              ? m.sender_id === otherUserId && m.is_read === false
              : m.receiver_id === myId && m.is_read === false
          )
          .map((m) => m.id)

        if (unreadIds.length > 0) {
          await supabase.from('messages').update({ is_read: true }).in('id', unreadIds)
          setThreads((prev) =>
            prev.map((t) => (t.id === otherUserId ? { ...t, unreadCount: 0 } : t))
          )
        }
      }
    },
    []
  )

  const fetchResidentThreads = useCallback(async () => {
    const [{ data: allMessages, error: fetchErr }, { data: allProfiles }] = await Promise.all([
      supabase.from('messages').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('id, fullname, email, role'),
    ])

    if (fetchErr || !allMessages || !allProfiles) {
      if (fetchErr) console.error('Fetch messages error:', fetchErr)
      return
    }

    const staffSet = new Set(
      allProfiles
        .filter(
          (p) =>
            CHAT_HANDLER_ROLES.includes((p.role || '').toLowerCase()) ||
            p.email === 'mchaeldeleon@gmail.com'
        )
        .map((p) => p.id)
    )
    setHandlerIds(Array.from(staffSet))

    // Group conversations by resident so both Captain and Secretary see all resident inquiries
    const residentProfiles = allProfiles.filter((p) => (p.role || 'resident').toLowerCase() === 'resident')

    const threadList: Thread[] = residentProfiles
      .map((resident): Thread | null => {
        const threadMsgs = allMessages.filter(
          (m) =>
            (m.sender_id === resident.id || m.receiver_id === resident.id) &&
            Boolean(m.content)
        )
        if (threadMsgs.length === 0) return null

        const lastMsg = threadMsgs[0]
        const unreadCount = threadMsgs.filter(
          (m) => m.sender_id === resident.id && m.is_read === false
        ).length

        return {
          id: resident.id,
          fullname: resident.fullname ?? undefined,
          email: resident.email ?? undefined,
          lastMessage: lastMsg?.content || '',
          lastMessageAt: lastMsg?.created_at,
          unreadCount,
        }
      })
      .filter((t): t is Thread => t !== null)
      .sort((a, b) => {
        const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0
        const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0
        return timeB - timeA
      })

    setThreads(threadList)
  }, [])

  useEffect(() => {
    const init = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) {
        setLoading(false)
        return
      }

      const myId = user.id
      setUserId(myId)

      const { data: myProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', myId)
        .maybeSingle()

      const storedRole =
        typeof window !== 'undefined' ? localStorage.getItem('userRole') : null
      const resolvedRole =
        user.email === 'mchaeldeleon@gmail.com'
          ? 'super_admin'
          : myProfile?.role || storedRole || 'resident'

      setUserRole(resolvedRole)

      const handlerFlag = CHAT_HANDLER_ROLES.includes(resolvedRole.toLowerCase())

      if (handlerFlag) {
        await fetchResidentThreads()
      } else {
        // Resident: route messages to the Barangay Captain (or Secretary if Captain isn't found)
        let { data: admin } = await supabase
          .from('profiles')
          .select('id, fullname, email')
          .eq('email', 'mchaeldeleon@gmail.com')
          .maybeSingle()

        if (!admin) {
          const { data: fallbackAdmin } = await supabase
            .from('profiles')
            .select('id, fullname, email')
            .in('role', ['captain', 'super_admin', 'secretary'])
            .limit(1)
            .maybeSingle()
          admin = fallbackAdmin
        }

        if (admin) {
          const residentThread: Thread = {
            id: admin.id,
            fullname: 'Barangay Captain & Secretary',
            email: admin.email,
            lastMessage: '',
            unreadCount: 0,
          }
          setActiveThread(residentThread)
          await loadThreadMessages(admin.id, myId, false)
        }
      }

      setLoading(false)
    }

    init()
  }, [fetchResidentThreads, loadThreadMessages])

  // Realtime subscription
  useEffect(() => {
    if (!userId) return

    const topic = `messages_realtime_${userId}_${Date.now()}`
    const channel = supabase
      .channel(topic)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload: any) => {
          const msg: Message = payload.new

          if (isChatHandler) {
            if (
              activeThread &&
              (msg.sender_id === activeThread.id || msg.receiver_id === activeThread.id)
            ) {
              setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
              if (msg.sender_id === activeThread.id && msg.is_read === false) {
                await supabase.from('messages').update({ is_read: true }).eq('id', msg.id)
              }
            }
            await fetchResidentThreads()
          } else {
            if (msg.sender_id === userId || msg.receiver_id === userId) {
              setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
              if (msg.receiver_id === userId && msg.is_read === false) {
                await supabase.from('messages').update({ is_read: true }).eq('id', msg.id)
              }
            }
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId, activeThread, isChatHandler, fetchResidentThreads])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const openThread = async (profile: Thread) => {
    if (!userId) return
    setActiveThread(profile)
    await loadThreadMessages(profile.id, userId, true)
  }

  const sendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    if (!newMessage.trim() || !userId || !activeThread || sending) return

    const text = newMessage.trim()
    setNewMessage('')
    setSending(true)

    const { data, error } = await supabase
      .from('messages')
      .insert({
        sender_id: userId,
        receiver_id: activeThread.id,
        content: text,
        is_read: false,
      })
      .select()
      .single()

    if (error) {
      alert('Error sending: ' + error.message)
      setNewMessage(text)
      setSending(false)
      return
    }

    if (data) {
      setMessages((prev) => (prev.some((m) => m.id === data.id) ? prev : [...prev, data]))
      if (isChatHandler) {
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id
              ? { ...t, lastMessage: text, lastMessageAt: data.created_at }
              : t
          )
        )
      }
    }

    setSending(false)
  }

  if (loading) {
    return <div className="p-8 text-center text-gray-500">Loading chat...</div>
  }

  // ===== CAPTAIN & SECRETARY SHARED INBOX =====
  if (isChatHandler) {
    const filteredThreads = threads.filter(
      (t) =>
        t.fullname?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        t.email?.toLowerCase().includes(searchTerm.toLowerCase())
    )

    return (
      <div className="max-w-6xl mx-auto h-[calc(100vh-8rem)] grid grid-cols-1 md:grid-cols-3 bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
        {/* Left Sidebar: Resident Conversations */}
        <div className="border-r border-gray-200 flex flex-col bg-gray-50/50">
          <div className="p-4 border-b border-gray-200 bg-white">
            <h2 className="font-bold text-[#0A3A2A] mb-3">
              Conversations ({threads.length})
            </h2>
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search resident..."
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {filteredThreads.length === 0 ? (
              <p className="p-6 text-sm text-gray-500 text-center">No conversations yet.</p>
            ) : (
              filteredThreads.map((t) => (
                <button
                  key={t.id}
                  onClick={() => openThread(t)}
                  className={`w-full text-left p-4 border-b border-gray-100 hover:bg-[#E8F5F1]/60 transition flex items-start justify-between gap-2 ${
                    activeThread?.id === t.id ? 'bg-[#E8F5F1] border-l-4 border-l-[#0A3A2A]' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-gray-900 truncate">
                      {t.fullname || t.email}
                    </p>
                    <p className="text-xs text-gray-500 truncate mt-0.5">
                      {t.lastMessage || 'No messages yet'}
                    </p>
                  </div>
                  {t.unreadCount > 0 && activeThread?.id !== t.id && (
                    <span className="bg-[#0A3A2A] text-white text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                      {t.unreadCount}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </div>

        {/* Right Pane: Active Resident Conversation */}
        <div className="md:col-span-2 flex flex-col bg-white">
          {activeThread ? (
            <>
              <div className="p-4 border-b border-gray-200 flex items-center gap-3 bg-white">
                <div className="w-9 h-9 rounded-full bg-[#E8F5F1] text-[#0A3A2A] flex items-center justify-center font-bold text-sm">
                  {activeThread.fullname ? (
                    activeThread.fullname.charAt(0).toUpperCase()
                  ) : (
                    <User className="w-4 h-4" />
                  )}
                </div>
                <div>
                  <h1 className="font-bold text-gray-900 text-sm">
                    {activeThread.fullname || activeThread.email}
                  </h1>
                  {activeThread.email && activeThread.fullname && (
                    <p className="text-xs text-gray-500">{activeThread.email}</p>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/40">
                {messages.length === 0 ? (
                  <p className="text-center text-sm text-gray-400 py-8">
                    No messages in this thread yet.
                  </p>
                ) : (
                  messages.map((m) => {
                    const isOfficialSide =
                      m.sender_id !== activeThread.id || handlerIds.includes(m.sender_id)
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isOfficialSide ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                            isOfficialSide
                              ? 'bg-[#0A3A2A] text-white rounded-br-none'
                              : 'bg-white border border-gray-200 text-gray-900 rounded-bl-none shadow-sm'
                          }`}
                        >
                          {m.content}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-1 px-1">
                          <span>
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {isOfficialSide && m.is_read && (
                            <CheckCheck className="w-3 h-3 text-[#0A3A2A]" />
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <form onSubmit={sendMessage} className="p-4 border-t border-gray-200 flex gap-2 bg-white">
                <input
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim() || sending}
                  className="bg-[#0A3A2A] text-white px-4 py-2.5 rounded-xl hover:bg-[#155A43] transition disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-gray-400 space-y-2">
              <MessageSquare className="w-10 h-10 text-gray-300" />
              <p className="text-sm">Select a conversation to start replying</p>
            </div>
          )}
        </div>
      </div>
    )
  }

  // ===== RESIDENT VIEW =====
  return (
    <div className="max-w-3xl mx-auto h-[calc(100vh-8rem)] flex flex-col bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-[#0A3A2A] text-white">
        <div className="flex items-center gap-2.5">
          <MessageSquare className="w-5 h-5" />
          <div>
            <h1 className="text-base font-bold">Barangay Support Chat</h1>
            <p className="text-xs text-teal-100">Direct line to Barangay Captain & Secretary</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-gray-50/40">
        {messages.length === 0 ? (
          <p className="text-center text-sm text-gray-400 py-10">
            No messages yet. Say hello to your barangay!
          </p>
        ) : (
          messages.map((m) => {
            const isMine = m.sender_id === userId
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-sm ${
                    isMine
                      ? 'bg-[#0A3A2A] text-white rounded-br-none'
                      : 'bg-white border border-gray-200 text-gray-900 rounded-bl-none shadow-sm'
                  }`}
                >
                  {m.content}
                </div>
                <div className="flex items-center gap-1 text-[10px] text-gray-400 mt-1 px-1">
                  <span>
                    {new Date(m.created_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {isMine && m.is_read && <CheckCheck className="w-3 h-3 text-[#0A3A2A]" />}
                </div>
              </div>
            )
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={sendMessage} className="p-4 border-t border-gray-200 flex gap-2 bg-white">
        <input
          value={newMessage}
          onChange={(e) => setNewMessage(e.target.value)}
          placeholder="Type your message..."
          className="flex-1 px-4 py-2.5 border border-gray-300 rounded-xl text-sm text-gray-900 placeholder-gray-400 focus:ring-2 focus:ring-[#0A3A2A] outline-none"
        />
        <button
          type="submit"
          disabled={!newMessage.trim() || sending || !activeThread}
          className="bg-[#0A3A2A] text-white px-4 py-2.5 rounded-xl hover:bg-[#155A43] transition disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  )
}