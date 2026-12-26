import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useMarkAllNotificationsRead, useMarkNotificationRead, useNotificationsPage, useUnreadNotificationCount } from '@/api/queries'
import type { CrmNotification } from '@/api/crmApi'
import { cn } from '@/lib/utils'
import { notificationIcon, notificationKind, notificationRoute, timeAgo } from './notificationUi'

type Tab = 'all' | 'unread'

/** Today, Yesterday or Earlier. */
function dayLabel(iso: string): string {
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const at = new Date(iso).getTime()
  if (at >= start.getTime()) return 'Today'
  start.setDate(start.getDate() - 1)
  return at >= start.getTime() ? 'Yesterday' : 'Earlier'
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const [tab, setTab] = useState<Tab>('all')
  const { data: unread = 0 } = useUnreadNotificationCount()
  const { items, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } = useNotificationsPage(tab === 'unread')
  const markRead = useMarkNotificationRead()
  const markAll = useMarkAllNotificationsRead()

  function open(n: CrmNotification) {
    if (!n.is_read) {
      markRead.mutate(n.id, {
        onError: (err) => show({ title: err instanceof Error ? err.message : "Couldn't mark as read", tone: 'error' }),
      })
    }
    const to = notificationRoute(n.entity_type, n.entity_id)
    if (to) navigate(to)
  }

  function readAll() {
    markAll.mutate(undefined, {
      onSuccess: () => show({ title: 'All notifications marked as read', tone: 'success' }),
      onError: (err) => show({ title: err instanceof Error ? err.message : "Couldn't mark all as read", tone: 'error' }),
    })
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Notifications" />
      <div className="mx-auto w-full max-w-2xl space-y-3 p-3 sm:p-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex rounded-full bg-[var(--surface-hover)] p-1" role="tablist">
            {(['all', 'unread'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={cn('flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold', tab === t ? 'bg-[var(--surface)] text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)]')}
              >
                {t === 'all' ? 'All' : 'Unread'}
                {t === 'unread' && unread > 0 && <span className="rounded-full bg-[var(--error)] px-1.5 text-[11px] font-semibold leading-4 text-white">{unread}</span>}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={unread === 0 || markAll.isPending}
            onClick={readAll}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-[13px] font-semibold text-[var(--accent-strong)] ring-1 ring-[var(--border)] disabled:text-[var(--text-muted)] disabled:opacity-60"
          >
            <CheckCheck size={15} aria-hidden /> Mark all read
          </button>
        </div>

        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p className="py-8 text-center text-[13px] text-[var(--error)]">Couldn't load notifications. Reopen the page to retry.</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-14 text-center text-[var(--text-muted)]">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface-hover)]">
              <Bell size={24} aria-hidden />
            </span>
            <p className="text-[13.5px] font-medium">{tab === 'unread' ? 'No unread notifications.' : 'No notifications yet.'}</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {items.map((n, index) => {
              const kind = notificationKind(n.entity_type)
              const day = dayLabel(n.created_at)
              const newDay = index === 0 || dayLabel(items[index - 1].created_at) !== day
              return (
                <li key={n.id}>
                  {newDay && <h2 className="px-1 pb-1.5 pt-1 text-[12.5px] font-semibold text-[var(--text-muted)]">{day}</h2>}
                  <button
                    type="button"
                    onClick={() => open(n)}
                    className={cn('flex w-full items-start gap-3 rounded-2xl bg-[var(--surface)] p-3 text-left ring-1', n.is_read ? 'ring-[var(--border)]' : 'shadow-sm ring-[var(--accent-border)]')}
                  >
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl [&>svg]:h-5 [&>svg]:w-5" style={{ background: `${kind.color}1f`, color: kind.color }}>
                      {notificationIcon(n.entity_type)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-semibold" style={{ color: kind.color }}>
                          {kind.label}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-[11.5px] text-[var(--text-muted)]">
                          {timeAgo(n.created_at)}
                          {!n.is_read && <span className="h-2 w-2 rounded-full bg-[var(--accent)]" aria-label="Unread" />}
                        </span>
                      </span>
                      <span className={cn('mt-0.5 block break-words text-[14px] leading-snug text-[var(--text-h)]', n.is_read ? 'font-medium' : 'font-bold')}>{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block break-words text-[13px] leading-snug text-[var(--text-muted)]">{n.message}</span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
    </div>
  )
}
