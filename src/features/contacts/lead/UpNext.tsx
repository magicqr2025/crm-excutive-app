import { useState } from 'react'
import { BellRing, CalendarClock, ChevronRight, type LucideIcon } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import type { CrmFollowup, CrmMeeting } from '@/api/crmApi'
import { KIND_COLOR } from './leadConstants'
import { followupInstant, whenLabel } from './leadMath'

const MAX_ROWS = 3

/** What is waiting on this client: open follow-ups and scheduled meetings, soonest first. Nothing waiting, nothing shown. */
export function UpNext({
  followups,
  meetings,
  onFollowups,
  onMeeting,
}: {
  followups: CrmFollowup[]
  meetings: CrmMeeting[]
  onFollowups: () => void
  onMeeting: (id: string) => void
}) {
  const [now] = useState(() => Date.now())
  const items = [
    ...followups
      .filter((f) => f.followup_status !== '2')
      .map((f) => ({ id: `f-${f.id}`, title: 'Follow-up', at: followupInstant(f), note: f.note, icon: BellRing as LucideIcon, color: KIND_COLOR.followup, open: onFollowups })),
    ...meetings
      .filter((m) => m.meeting_status === 'scheduled')
      .map((m) => ({ id: `m-${m.id}`, title: 'Meeting', at: new Date(m.meeting_time), note: m.meeting_type || m.meeting_summary, icon: CalendarClock as LucideIcon, color: KIND_COLOR.meeting, open: () => onMeeting(m.id) })),
  ].sort((a, b) => (a.at?.getTime() ?? 0) - (b.at?.getTime() ?? 0))

  if (items.length === 0) return null

  return (
    <div className="space-y-1.5">
      {items.slice(0, MAX_ROWS).map(({ id, title, at, note, icon: Icon, color, open }) => (
        <button
          key={id}
          type="button"
          onClick={open}
          className="flex w-full items-center gap-2.5 rounded-xl border border-l-4 px-3 py-2 text-left"
          style={{ borderColor: `color-mix(in srgb, ${color} 35%, transparent)`, borderLeftColor: color, background: `color-mix(in srgb, ${color} 10%, var(--surface))` }}
        >
          <Icon size={18} className="shrink-0" style={{ color }} />
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-x-2 text-[13.5px] font-semibold text-[var(--text-h)]">
              {title}
              {at && <span className="font-medium">· {whenLabel(at)}</span>}
              {at && at.getTime() < now && <Badge tone="error">Overdue</Badge>}
            </span>
            {note && <span className="block truncate text-[12px] text-[var(--text-muted)]">{note}</span>}
          </span>
          <ChevronRight size={16} className="shrink-0 text-[var(--text-muted)]" />
        </button>
      ))}
      {items.length > MAX_ROWS && <p className="text-center text-[12px] text-[var(--text-muted)]">+{items.length - MAX_ROWS} more in Follow-up and Meeting</p>}
    </div>
  )
}
