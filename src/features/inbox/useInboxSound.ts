import { useEffect, useRef } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Capacitor } from '@capacitor/core'
import * as inboxApi from '@/api/inboxApi'
import { useAuthStore, useCanAccess } from '@/store/useAuthStore'
import { installToneUnlock, playWhatsappTone } from '@/lib/alertTones'

const POLL_MS = 8000

/**
 * Plays the WhatsApp tone when a customer's message arrives, on any page. There is no live stream here, so it
 * polls the chat list (same cache entry as the inbox's own). Mount once (AppShell).
 */
export function useInboxSound() {
  const canView = useCanAccess('inbox')
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const businessId = useAuthStore((s) => s.activeBusinessId)
  // The newest customer message already accounted for (server time). Unset until the first load, so old ones stay quiet.
  const newest = useRef<{ owner: string; at: number } | null>(null)

  const { data } = useQuery({
    queryKey: ['conversations', ''],
    queryFn: () => inboxApi.fetchConversations(),
    enabled: canView && Boolean(businessId),
    refetchInterval: POLL_MS,
    // Keep checking while the tab or app is behind something else: that is when the sound matters most.
    refetchIntervalInBackground: true,
  })

  useEffect(() => installToneUnlock(), [])

  useEffect(() => {
    if (!data) return
    const owner = `${userId}:${businessId}`
    const since = newest.current?.owner === owner ? newest.current.at : null
    // In the Android app, chats assigned to me ring through their phone notification instead.
    const chats = Capacitor.isNativePlatform() ? data.filter((c) => c.assignedAgentId !== userId) : data
    const received = chats.map((c) => ({ id: c.id, at: c.lastCustomerMessageAt ? Date.parse(c.lastCustomerMessageAt) : 0 }))
    newest.current = { owner, at: Math.max(since ?? 0, ...received.map((c) => c.at)) }
    if (since === null) return
    // The chat open on screen stays quiet; the message appears right there.
    const openChat = document.visibilityState === 'visible' ? window.location.pathname : ''
    if (received.some((c) => c.at > since && !openChat.endsWith(`/inbox/${c.id}`))) playWhatsappTone()
  }, [data, userId, businessId])
}
