import { PageLoader } from '@/components/ui/Spinner'
import { useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowRightLeft, BellRing, CalendarCheck, ClipboardEdit, Handshake, Layers, Mail, Users, Wallet, MessageSquareText, PhoneIncoming, PhoneMissed, PhoneOutgoing, StickyNote, Tag, UserPlus } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { useCallLogsForLead, useContactActiveFollowups, useDeals, useLeadActivity, useLeadNotes, useLeadStatuses, useMeetings, useStaffList } from '@/api/queries'
import type { CrmActivityEntry, CrmCallLog, CrmDeal, CrmFollowup, CrmLead, CrmLeadNote, CrmMeeting, StaffMember } from '@/api/crmApi'
import { formatDate as formatIstDate, formatTime as formatIstTime } from '@/lib/followupFormat'
import { cn, formatTalkTime } from '@/lib/utils'
import { formatDate } from '@/lib/dateFormat'

// Entries shown before "View more".
const COLLAPSED_ENTRIES = 4

type Tab = 'about' | 'timeline'

// created_at / call_time are real UTC instants (unlike followup_date/time,
// which need followupFormat's IST decoding), so plain locale formatting.
function dayLabel(iso: string) {
  return formatDate(iso)
}
function timeLabel(iso: string) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}
function durationLabel(seconds: number | null) {
  return seconds ? formatTalkTime(seconds) : null
}

interface TimelineItem {
  id: string
  at: string
  icon: ReactNode
  iconClass: string
  title: string
  /** Who did it, e.g. "Prateek (admin)". */
  by?: string | null
  chips?: string[]
  remark?: string | null
  note?: string | null
}

function callLogItem(log: CrmCallLog, statusName: (id: string | null) => string | null): TimelineItem {
  if (log.source === 'device_sync') {
    const at = log.call_time ?? log.created_at
    const duration = durationLabel(log.duration_seconds)
    const answered = Boolean(log.duration_seconds)
    const title =
      log.call_type === 'incoming'
        ? answered ? 'Incoming Answered' : 'Incoming Missed'
        : log.call_type === 'missed'
          ? 'Missed Call'
          : answered ? 'Outgoing Answered' : 'Outgoing Missed'
    const Icon = !answered ? PhoneMissed : log.call_type === 'incoming' ? PhoneIncoming : PhoneOutgoing
    return {
      id: `call-${log.id}`,
      at,
      icon: <Icon size={13} />,
      iconClass: answered ? 'bg-[var(--success)]' : 'bg-[var(--error)]',
      title: `${title}${duration ? ` · ${duration}` : ''}`,
      by: log.by,
    }
  }
  const connected = log.outcome === 'connected'
  const status = statusName(log.lead_status_id)
  const talkTime = durationLabel(log.duration_seconds)
  return {
    id: `call-${log.id}`,
    // Disposed-at, not the paired call's start (call_time) — the paired device
    // call has its own entry at that moment, and this one follows it.
    at: log.created_at,
    icon: <ClipboardEdit size={13} />,
    iconClass: connected ? 'bg-[var(--success)]' : 'bg-[var(--error)]',
    title: `Lead Disposed | ${connected ? 'Connected' : 'Not Connected'}`,
    by: log.by,
    chips: [status, log.reason, talkTime ? `Talk time ${talkTime}` : null].filter((c): c is string => Boolean(c)),
    remark: log.remark,
    note: log.followup_date
      ? `Follow-up: ${formatIstDate(log.followup_date)}${log.followup_time ? ` ${formatIstTime(log.followup_time)}` : ''}`
      : null,
  }
}

const ACTIVITY_ICON: Record<string, ReactNode> = {
  discussion: <MessageSquareText size={13} />,
  transfer: <ArrowRightLeft size={13} />,
  label: <Tag size={13} />,
  campaign: <ArrowRightLeft size={13} />,
  followup: <BellRing size={13} />,
  deal: <Handshake size={13} />,
  meeting: <CalendarCheck size={13} />,
  payment: <Wallet size={13} />,
  email: <Mail size={13} />,
  status: <Layers size={13} />,
  group: <Users size={13} />,
  note: <StickyNote size={13} />,
}

function activityItem(entry: CrmActivityEntry): TimelineItem {
  return {
    id: `activity-${entry.id}`,
    at: entry.created_at,
    icon: ACTIVITY_ICON[entry.kind] ?? <MessageSquareText size={13} />,
    iconClass: 'bg-[var(--info)]',
    title: entry.summary,
    by: entry.actor,
  }
}

// Records that exist but have no timeline line (made before the log recorded them, or on a path that doesn't log).
// A record counts as logged when the log has an entry of its kind within a few minutes of its creation.
const SAME_MOMENT_MS = 5 * 60 * 1000

function recordItems({
  lead,
  deals,
  meetings,
  followups,
  notes,
  staff,
  logged,
}: {
  lead: CrmLead
  deals: CrmDeal[]
  meetings: CrmMeeting[]
  followups: CrmFollowup[]
  notes: CrmLeadNote[]
  staff: StaffMember[]
  logged: CrmActivityEntry[]
}): TimelineItem[] {
  const byStaff = (id: string | null | undefined) => {
    const m = id ? staff.find((s) => s.user_id === id) : undefined
    const name = m ? [m.first_name, m.last_name].filter(Boolean).join(' ') : ''
    return name ? (m?.is_admin ? `${name} (admin)` : name) : null
  }
  const isLogged = (kind: string, at: string) =>
    logged.some((e) => e.kind === kind && Math.abs(new Date(e.created_at).getTime() - new Date(at).getTime()) <= SAME_MOMENT_MS)
  const out: TimelineItem[] = []
  for (const d of deals) {
    if (d.contact_id !== lead.contact_id || isLogged('deal', d.created_at)) continue
    out.push({ id: `deal-${d.id}`, at: d.created_at, icon: ACTIVITY_ICON.deal, iconClass: 'bg-[var(--info)]', title: `Deal created: ${d.deal_name} (₹${Math.round(d.deal_amount).toLocaleString('en-IN')})` })
  }
  for (const m of meetings) {
    if (m.contact_id !== lead.contact_id || isLogged('meeting', m.created_at)) continue
    out.push({
      id: `meeting-${m.id}`,
      at: m.created_at,
      icon: ACTIVITY_ICON.meeting,
      iconClass: 'bg-[var(--info)]',
      title: `Meeting scheduled for ${new Date(m.meeting_time).toLocaleString()}`,
      by: byStaff(m.created_by),
    })
  }
  for (const f of followups) {
    if (!f.created_at || isLogged('followup', f.created_at)) continue
    out.push({
      id: `followup-${f.id}`,
      at: f.created_at,
      icon: ACTIVITY_ICON.followup,
      iconClass: 'bg-[var(--info)]',
      title: `Follow-up scheduled for ${formatIstDate(f.followup_date)} ${formatIstTime(f.followup_time)}`,
      by: byStaff(f.created_by),
    })
  }
  for (const n of notes) {
    if (isLogged('note', n.created_at)) continue
    out.push({ id: `note-${n.id}`, at: n.created_at, icon: ACTIVITY_ICON.note, iconClass: 'bg-[var(--info)]', title: `Note added: ${n.content}`, by: n.by })
  }
  return out
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-2 py-1.5 text-[13px]">
      <span className="text-[var(--text-muted)]">{label}</span>
      <span className="min-w-0 break-words text-[var(--text-h)]">{value || '—'}</span>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-b border-[var(--border)] px-4 py-3 last:border-b-0">
      <p className="mb-1 text-[13px] font-semibold text-[var(--text-h)]">{title}</p>
      {children}
    </div>
  )
}

// Lead history shown while calling: "About" (the lead's details) and
// "Timeline" (every disposition, device call and activity entry, newest first).
export function LeadHistoryPanel({ lead, showAbout = true }: { lead: CrmLead; showAbout?: boolean }) {
  const [tab, setTab] = useState<Tab>('timeline')
  // Collapsed, the timeline shows only the newest entries; View more opens the rest.
  const [expanded, setExpanded] = useState(false)
  const { data: callLogs = [], isLoading: loadingCalls } = useCallLogsForLead(lead.id)
  const { data: activity = [], isLoading: loadingActivity } = useLeadActivity(lead.id)
  const { data: statuses = [] } = useLeadStatuses()
  const { data: dealData } = useDeals(lead.contact_id)
  const { data: allMeetings = [] } = useMeetings(lead.contact_id)
  const { data: followups = [] } = useContactActiveFollowups(lead.contact_id)
  const { data: notes = [] } = useLeadNotes(lead.id)
  const { data: staff = [] } = useStaffList()

  const groups = useMemo(() => {
    const statusName = (id: string | null) => statuses.find((s) => s.id === id)?.lead_status ?? null
    const items: TimelineItem[] = [
      ...callLogs.map((log) => callLogItem(log, statusName)),
      ...activity.map(activityItem),
      ...recordItems({ lead, deals: dealData?.deals ?? [], meetings: allMeetings, followups, notes, staff, logged: activity }),
      {
        id: 'created',
        at: lead.created_at,
        icon: <UserPlus size={13} />,
        iconClass: 'bg-[var(--accent)]',
        title: 'Lead Created',
      },
    ].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

    const byDay: { day: string; items: TimelineItem[] }[] = []
    for (const item of items) {
      const day = dayLabel(item.at)
      const last = byDay[byDay.length - 1]
      if (last && last.day === day) last.items.push(item)
      else byDay.push({ day, items: [item] })
    }
    return byDay
  }, [callLogs, activity, statuses, lead, dealData, allMeetings, followups, notes, staff])

  const latestRemark = callLogs.find((log) => log.remark)
  const totalCount = groups.reduce((n, g) => n + g.items.length, 0)
  const hiddenCount = Math.max(0, totalCount - COLLAPSED_ENTRIES)
  const visibleGroups = useMemo(() => {
    if (expanded) return groups
    let left = COLLAPSED_ENTRIES
    const out: typeof groups = []
    for (const g of groups) {
      if (left <= 0) break
      out.push({ day: g.day, items: g.items.slice(0, left) })
      left -= g.items.length
    }
    return out
  }, [groups, expanded])

  return (
    <div className="overflow-hidden rounded-2xl border border-[var(--border)]">
      {showAbout ? (
      <div className="grid grid-cols-2 border-b border-[var(--border)]">
        {(['about', 'timeline'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              'border-b-2 py-2.5 text-[13px] font-semibold capitalize',
              tab === t
                ? 'border-[var(--accent)] text-[var(--text-h)]'
                : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--surface-hover)]',
            )}
          >
            {t}
          </button>
        ))}
      </div>
      ) : (
        <p className="border-b border-[var(--border)] px-4 py-2.5 text-[13px] font-semibold text-[var(--text-h)]">Timeline</p>
      )}

      {showAbout && tab === 'about' ? (
        <div className="max-h-[440px] overflow-y-auto">
          <Section title="Basic Details">
            <Row label="Lead Name" value={lead.contact_name} />
            <Row label="Mobile Number" value={lead.contact_phone} />
            <Row label="Email Address" value={lead.contact_email} />
            <Row label="Creation Time" value={`${dayLabel(lead.created_at)} ${timeLabel(lead.created_at)}`} />
          </Section>
          <Section title="Lead Progress">
            <Row label="Status" value={lead.lead_status ? <Badge tone="accent">{lead.lead_status}</Badge> : 'Fresh Inquiry'} />
            <Row
              label="Follow-Up Date"
              value={
                lead.followup_date
                  ? `${formatIstDate(lead.followup_date)}${lead.followup_time ? ` ${formatIstTime(lead.followup_time)}` : ''}`
                  : null
              }
            />
            <Row label="Tag" value={lead.tag_name} />
            <Row label="Deal Amount" value={lead.deal_value} />
            <Row label="User Assigned" value={lead.assign_staff_name ?? (lead.assign_to_staff_id ? null : 'Unassigned')} />
            <Row label="Pipeline" value={lead.lead_campaigns.map((c) => c.name).join(', ')} />
          </Section>
          <Section title="Latest Remark">
            <Row label="Remark" value={latestRemark?.remark ?? lead.discussion} />
            {latestRemark && <Row label="Date" value={`${dayLabel(latestRemark.created_at)} ${timeLabel(latestRemark.created_at)}`} />}
          </Section>
        </div>
      ) : loadingCalls || loadingActivity ? (
        <PageLoader label="Loading history…" />
      ) : (
        <div className="max-h-[440px] overflow-y-auto px-4 py-3">
          {visibleGroups.map((group) => (
            <div key={group.day} className="grid grid-cols-[92px_1fr] gap-3">
              <div className="pt-1">
                <span className="inline-block rounded-md bg-[var(--surface-hover)] px-2 py-1 text-[11px] font-medium text-[var(--text)]">
                  {group.day}
                </span>
              </div>
              <ol className="border-l border-[var(--border)] pl-4">
                {group.items.map((item) => (
                  <li key={item.id} className="relative pb-4">
                    <span
                      className={cn(
                        'absolute -left-[27px] top-0.5 flex h-[22px] w-[22px] items-center justify-center rounded-full text-white',
                        item.iconClass,
                      )}
                    >
                      {item.icon}
                    </span>
                    <p className="text-[13px] font-medium text-[var(--text-h)]">
                      {item.title} <span className="text-[var(--text-muted)]">| {timeLabel(item.at)}</span>
                    </p>
                    {item.by && <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">by {item.by}</p>}
                    {item.chips && item.chips.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {item.chips.map((chip) => (
                          <Badge key={chip} tone="neutral">{chip}</Badge>
                        ))}
                      </div>
                    )}
                    {item.remark && (
                      <p className="mt-1.5 text-[12.5px] text-[var(--text)]">
                        <span className="font-semibold text-[var(--text-h)]">Remark: </span>
                        {item.remark}
                      </p>
                    )}
                    {item.note && <p className="mt-1 text-[12px] text-[var(--text-muted)]">{item.note}</p>}
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="w-full rounded-lg border border-[var(--border)] py-2 text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)]"
            >
              {expanded ? 'Show less' : `View more (${hiddenCount} earlier ${hiddenCount === 1 ? 'entry' : 'entries'})`}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
