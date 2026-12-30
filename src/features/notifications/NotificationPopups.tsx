import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Capacitor } from '@capacitor/core'
import { X } from 'lucide-react'
import { fetchNotificationsPage, type CrmNotification } from '@/api/crmApi'
import { fetchRecentConversations } from '@/api/inboxApi'
import { useMarkNotificationRead } from '@/api/queries'
import { useAuthStore } from '@/store/useAuthStore'
import { playNormalTone, playTaskTone } from '@/lib/alertTones'
import { notificationIcon, notificationRoute } from './notificationUi'

const POLL_MS = 15_000
const SHOW_MS = 10_000
const MAX_SHOWN = 3
// A notification made this soon after a customer's message came from that message (server times).
const FROM_MESSAGE_MS = 30_000

/** The notification tone, unless a WhatsApp message arrived with it: that already has its own tone. */
async function playNotificationTone(fresh: CrmNotification[]) {
  // No inbox access (or the request failed) means no WhatsApp tone either, so nothing to hold back for.
  const chats = await fetchRecentConversations().catch(() => [])
  const messageTimes = chats.flatMap((c) => (c.lastCustomerMessageAt ? [Date.parse(c.lastCustomerMessageAt)] : []))
  const alone = fresh.filter((n) => {
    const at = Date.parse(n.created_at)
    return !messageTimes.some((t) => at - t > -5_000 && at - t < FROM_MESSAGE_MS)
  })
  if (alone.some((n) => n.entity_type === 'task')) playTaskTone()
  else if (alone.length > 0) playNormalTone()
}

/**
 * In the browser, a new notification pops up at the top of the screen; tapping it opens what it is about. The
 * Android app doesn't need this: it already gets a system notification from the push.
 */
export function NotificationPopups() {
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const markRead = useMarkNotificationRead()
  const [popups, setPopups] = useState<CrmNotification[]>([])
  // The newest notification already accounted for (server time). null until the first load, so old ones never pop up.
  const newest = useRef<{ owner: string; at: number } | null>(null)
  const timers = useRef<number[]>([])

  const { data } = useQuery({
    queryKey: ['notifications', 'popup', userId, businessId],
    queryFn: () => fetchNotificationsPage({ page: 1, unreadOnly: true }),
    enabled: Boolean(userId) && !Capacitor.isNativePlatform(),
    refetchInterval: POLL_MS,
    // So the alert tone also plays while the tab is behind something else.
    refetchIntervalInBackground: true,
  })

  useEffect(() => {
    if (!data) return
    const owner = `${userId}:${businessId}`
    const latest = Math.max(0, ...data.items.map((n) => Date.parse(n.created_at)))
    if (newest.current?.owner !== owner) {
      newest.current = { owner, at: latest }
      setPopups([])
      return
    }
    const since = newest.current.at
    const fresh = data.items.filter((n) => Date.parse(n.created_at) > since).slice(0, MAX_SHOWN)
    if (fresh.length === 0) return
    newest.current = { owner, at: latest }
    void playNotificationTone(fresh)
    setPopups((prev) => [...fresh, ...prev].slice(0, MAX_SHOWN))
    const ids = new Set(fresh.map((n) => n.id))
    timers.current.push(window.setTimeout(() => setPopups((prev) => prev.filter((n) => !ids.has(n.id))), SHOW_MS))
  }, [data, userId, businessId])

  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const close = (id: string) => setPopups((prev) => prev.filter((n) => n.id !== id))

  function open(n: CrmNotification) {
    close(n.id)
    markRead.mutate(n.id)
    navigate(notificationRoute(n.entity_type, n.entity_id) ?? '/notifications')
  }

  if (popups.length === 0) return null

  return (
    <div aria-live="polite" className="fixed inset-x-3 top-14 z-[90] flex flex-col gap-2 sm:left-auto sm:right-4 sm:w-96">
      {popups.map((n) => (
        <div key={n.id} className="flex items-start gap-3 rounded-xl border border-[var(--accent-border)] bg-[var(--surface)] p-3 shadow-xl animate-in">
          <button type="button" onClick={() => open(n)} className="flex min-w-0 flex-1 items-start gap-3 text-left">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
              {notificationIcon(n.entity_type)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-semibold text-[var(--text-h)]">{n.title}</span>
              <span className="mt-0.5 line-clamp-2 block text-[12.5px] text-[var(--text-muted)]">{n.message}</span>
            </span>
          </button>
          <button type="button" onClick={() => close(n.id)} aria-label="Dismiss" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  )
}
