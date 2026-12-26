import type { ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CalendarCheck, CalendarClock, ChevronRight, Plus, type LucideIcon } from 'lucide-react'
import { useMeetingsPage, useMyFollowupsTabPage } from '@/api/queries'
import { KIND_COLOR } from '@/features/contacts/lead/leadConstants'
import { formatTime } from '@/lib/followupFormat'
import { useAuthStore } from '@/store/useAuthStore'

const SHOWN = 5

const clock = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })

interface Row {
  id: string
  to: string
  time: string
  title: string
  detail: string
}

/** One of today's lists: a heading with a plus button, then the rows in time order. */
function TodayList({ title, icon: Icon, color, rows, isLoading, listTo, addTo, addLabel, empty, openLabel }: { /** A page of its own for adding; without it the list page opens with its form showing. */ addTo?: string; openLabel: string; title: string; icon: LucideIcon; color: string; rows: Row[]; isLoading: boolean; listTo: string; addLabel: string; empty: ReactNode }) {
  const navigate = useNavigate()
  return (
    <section aria-label={title} className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center gap-2.5 border-b border-[var(--border)] py-2 pl-3.5 pr-2">
        <Icon size={18} aria-hidden style={{ color }} />
        <h2 className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--text-h)]">{title}</h2>
        <button
          type="button"
          onClick={() => (addTo ? navigate(addTo, { state: { back: '/home' } }) : navigate(listTo, { state: { create: true } }))}
          aria-label={addLabel}
          title={addLabel}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)] hover:bg-[var(--accent)] hover:text-[var(--ink)]"
        >
          <Plus size={19} />
        </button>
      </div>
      {isLoading ? (
        <p className="px-4 py-5 text-center text-[13px] text-[var(--text-muted)]">Loading…</p>
      ) : rows.length === 0 ? (
        // Nothing today: a button to the full page takes the list's place.
        <div className="flex flex-col items-center gap-2.5 px-4 py-4">
          <p className="text-center text-[13px] text-[var(--text-muted)]">{empty}</p>
          <Link to={listTo} className="flex h-11 w-full items-center justify-center rounded-xl border border-[var(--accent-border)] text-[13.5px] font-semibold text-[var(--accent-strong)] hover:bg-[var(--accent-bg)]">
            {openLabel}
          </Link>
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
          {rows.slice(0, SHOWN).map((row) => (
            <li key={row.id}>
              <Link to={row.to} className="flex items-center gap-3 px-3.5 py-3 hover:bg-[var(--surface-hover)]">
                <span className="w-[70px] shrink-0 rounded-lg py-1 text-center text-[12px] font-semibold tabular-nums text-[var(--text-h)]" style={{ background: `color-mix(in srgb, ${color} 14%, transparent)` }}>
                  {row.time}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold text-[var(--text-h)]">{row.title}</span>
                  <span className="block truncate text-[12px] text-[var(--text-muted)]">{row.detail}</span>
                </span>
                <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <Link to={listTo} className="flex h-11 items-center justify-center border-t border-[var(--border)] text-[13px] font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-hover)]">
          View all
        </Link>
      )}
    </section>
  )
}

/** The signed-in person's own open follow-ups due today, earliest first. */
export function TodayFollowups() {
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { items, isLoading } = useMyFollowupsTabPage(userId, 'today', {})
  const rows = [...items]
    .sort((a, b) => a.followup_time.localeCompare(b.followup_time))
    .map((f) => ({
      id: f.id,
      to: `/followups/${f.id}`,
      time: formatTime(f.followup_time),
      title: f.contact_name ?? 'Unknown contact',
      detail: f.note || f.contact_phone || 'Follow-up',
    }))
  return <TodayList title="Today’s follow-ups" icon={CalendarClock} color={KIND_COLOR.followup} rows={rows} isLoading={isLoading} listTo="/followups" addTo="/followups/new" openLabel="Open follow-ups" addLabel="New follow-up" empty="No follow-ups due today." />
}

/** Today's meetings (cancelled ones left out), earliest first. */
export function TodayMeetings() {
  // Local-day bounds: the same instants on every render within a day, so the query key stays stable.
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1)
  const { items, isLoading } = useMeetingsPage({ dateFrom: start.toISOString(), dateTo: end.toISOString() })
  const rows = items
    .filter((m) => m.meeting_status !== 'cancelled')
    .sort((a, b) => new Date(a.meeting_time).getTime() - new Date(b.meeting_time).getTime())
    .map((m) => ({
      id: m.id,
      to: `/meetings/${m.id}`,
      time: clock(m.meeting_time),
      title: m.contact_name ?? 'Unknown contact',
      detail: [m.meeting_type || 'Meeting', `${m.duration_minutes ?? 30} min`, m.meeting_status === 'completed' ? 'Completed' : ''].filter(Boolean).join(' · '),
    }))
  return <TodayList title="Today’s meetings" icon={CalendarCheck} color={KIND_COLOR.meeting} rows={rows} isLoading={isLoading} listTo="/meetings" addTo="/meetings/new" openLabel="Open meetings" addLabel="New meeting" empty="No meetings today." />
}
