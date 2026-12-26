import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarCheck, CalendarClock, Inbox, ListChecks, ShieldCheck, Phone, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { tint, useMenuSections } from './menu'
import { TodayFollowups, TodayMeetings } from './TodayLists'
import { MyMonthCard } from './MyMonthCard'
import { cn } from '@/lib/utils'
import { grantsAny, useAuthStore } from '@/store/useAuthStore'
import { RaisedForYou } from './RaisedForYou'
import { HomeFlags } from '@/features/flagRequests/HomeFlags'
import { useChatUnreadTotal } from '@/features/teamChat/useTeamChat'
import { useOpenTaskCount, useTodayFollowupCount, useTodayMeetingCount } from '@/api/queries'
import { useConversations } from '@/features/inbox/useInbox'
import { KIND_COLOR } from '@/features/contacts/lead/leadConstants'

/** The two-to-a-row shortcut buttons. */
const QUICK = 'flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-2xl px-3 text-[14px] font-semibold transition-transform active:scale-[0.98] motion-reduce:transition-none'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function HomePage() {
  const name = useAuthStore((s) => s.user?.name)
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const permissions = useAuthStore((s) => s.permissions)
  const canAccess = (feature: string | string[]) => isAdmin || grantsAny(permissions, feature)
  const first = name?.trim().split(/\s+/)[0]
  const chatUnread = useChatUnreadTotal()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { data: followupsToday } = useTodayFollowupCount(userId)
  const { data: meetingsToday } = useTodayMeetingCount()
  const { sections, counts, mine } = useMenuSections()
  const { data: openTasks } = useOpenTaskCount()
  // WhatsApp chats with messages you haven't read yet (same polled list the Inbox uses).
  const { data: conversations } = useConversations()
  const unreadChats = conversations?.filter((c) => (c.unreadCount ?? 0) > 0).length

  // "Today" strip: the four numbers that decide the day. Their tiles below then just show an arrow, so no count is shown twice.
  const allTodayStats: { to: string; label: string; n: number | undefined; icon: LucideIcon; color: string; feature: string }[] = [
    { to: '/contacts', label: 'New contacts', n: mine?.leads, icon: Users, color: '#db2777', feature: 'leads' },
    { to: '/followups', label: 'Follow-ups due', n: followupsToday, icon: CalendarClock, color: KIND_COLOR.followup, feature: 'followups' },
    { to: '/meetings', label: 'Meetings', n: meetingsToday, icon: CalendarCheck, color: KIND_COLOR.meeting, feature: 'meetings' },
    { to: '/inbox', label: 'Unread chats', n: unreadChats, icon: Inbox, color: '#16a34a', feature: 'inbox' },
    { to: '/tasks', label: 'Open tasks', n: openTasks, icon: ListChecks, color: KIND_COLOR.task, feature: 'tasks' },
    { to: '/call-logs', label: 'Calls made', n: mine?.calls.total, icon: Phone, color: KIND_COLOR.call, feature: 'call_logs' },
  ]
  // Only what the role may use, like orm-whatsapp's dashboard (admins see everything).
  const todayStats = allTodayStats.filter((t) => canAccess(t.feature))
  const inStrip = new Set(todayStats.map((s) => s.to))

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      {/* A phone goes straight from the header to today's numbers. */}
      <div className="hidden border-b border-[var(--border)] px-6 py-3 md:block">
        <p className="text-[17px] font-semibold text-[var(--text-h)]">{first ? `${greeting()}, ${first}` : greeting()}</p>
      </div>

      <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 px-3 pb-6 pt-3 sm:px-4 md:gap-5 md:px-6 md:pt-5">
        {/* Today: first thing under the header. */}
        <section aria-labelledby="home-today" className="flex flex-col gap-3">
          <h2 id="home-today" className="sr-only md:not-sr-only text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
            Today
          </h2>
          {/* Number first, then its name, with the icon as a faded mark behind them. 3 across, one row on a wide screen. */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:grid-cols-6">
            {todayStats.map(({ to, label, n, icon: Icon, color }) => (
              <Link
                key={to}
                to={to}
                className="relative isolate flex min-h-[104px] min-w-0 flex-col overflow-hidden rounded-2xl border p-3 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                style={{
                  background: `linear-gradient(155deg, var(--surface) 35%, color-mix(in srgb, ${color} 16%, var(--surface)))`,
                  borderColor: tint(color, 20),
                  boxShadow: `0 10px 22px -16px ${tint(color, 75)}`,
                }}
              >
                <Icon size={58} strokeWidth={1.5} aria-hidden className="absolute -bottom-2.5 -right-2.5 -z-10 -rotate-12 opacity-[0.16]" style={{ color }} />
                <span aria-hidden className="mb-2.5 h-1 w-6 rounded-full" style={{ background: color }} />
                <span className="font-display text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--text-h)]">{n ?? '–'}</span>
                <span className="mt-1.5 text-[11.5px] font-medium leading-tight text-[var(--text-muted)]">{label}</span>
              </Link>
            ))}
          </div>
        </section>

        {canAccess('leads') && (
          <div className="grid grid-cols-2 gap-2">
            <Link to="/contacts/new" className={cn(QUICK, 'bg-[var(--accent)] text-[var(--ink)]')}>
              <UserPlus size={18} aria-hidden />
              New Contact
            </Link>
            <Link to="/contacts" className={cn(QUICK, 'border border-[var(--accent-border)] bg-[var(--surface)] text-[var(--accent-strong)]')}>
              <Users size={18} aria-hidden />
              Contact List
            </Link>
          </div>
        )}

        <div className="empty:hidden">
          <RaisedForYou />
        </div>

        {isAdmin && (
          <Link
            to="/admin"
            className="group hidden md:flex items-center gap-3 rounded-2xl bg-[var(--accent-bg)] p-3.5 ring-1 ring-[var(--accent-border)] transition-[filter] hover:brightness-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface)] text-[var(--accent-strong)]">
              <ShieldCheck size={20} aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">Admin</span>
              <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">Manage your team and business</span>
            </span>
            <ArrowUpRight size={16} aria-hidden className="shrink-0 text-[var(--text-muted)] group-hover:text-[var(--text-h)]" />
          </Link>
        )}

        {/* Flags waiting for an answer, ahead of the menu. */}
        {canAccess('leads') && <HomeFlags />}

        {canAccess('followups') && <TodayFollowups />}
        {canAccess('meetings') && <TodayMeetings />}
        {canAccess(['deals', 'payments']) && <MyMonthCard toPerformance={canAccess('performance')} />}

        {sections.map((section) => (
          <section key={section.title} aria-label={section.title} className="hidden flex-col gap-3 md:flex">
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{section.title}</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {section.tiles.map(({ to, label, hint, icon: Icon, color }) => {
                const count = inStrip.has(to) ? undefined : counts[to]
                return (
                  <Link
                    key={to}
                    to={to}
                    className="group flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[var(--border)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
                  >
                    <span className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: tint(color, 13), color }}>
                      <Icon size={20} />
                      {to === '/team-chat' && chatUnread > 0 && (
                        <span
                          aria-label={`${chatUnread} unread`}
                          className="absolute -right-2 -top-2 min-w-5 rounded-full bg-[var(--error)] px-1.5 text-center text-[11px] font-semibold leading-5 text-white"
                        >
                          {chatUnread > 99 ? '99+' : chatUnread}
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{label}</span>
                      <span className="mt-0.5 block truncate text-[12px] text-[var(--text-muted)]">{hint}</span>
                    </span>
                    {count?.n !== undefined && count.n > 0 ? (
                      <span className="shrink-0 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-semibold" style={{ background: tint(color, 13), color: `color-mix(in srgb, ${color} 80%, var(--text-h))` }}>
                        <span className="font-mono-num">{count.n}</span> {count.suffix}
                      </span>
                    ) : (
                      <ArrowUpRight size={16} className="shrink-0 text-[var(--text-muted)] transition-colors group-hover:text-[var(--text-h)]" />
                    )}
                  </Link>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}
