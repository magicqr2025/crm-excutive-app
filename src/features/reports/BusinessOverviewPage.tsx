import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarCheck, CalendarClock, CalendarDays, Check, ChevronDown, ChevronRight, Handshake, LifeBuoy, ListChecks, Globe, UserPlus, UserX, Wallet, type LucideIcon } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { CalendarField } from '@/components/ui/CalendarField'
import { formatDate } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { rupees, toDay } from '@/features/performance/performanceUtils'
import { SubscriberGrowthWidget, TargetAchievedWidget } from './OverviewWidgets'
import { useDashboardSummary, useOpenTickets, usePublicTickets } from './reportQueries'
import { QueryState } from './reportParts'

type Preset = 'default' | 'today' | 'next7' | 'last7' | 'last30' | 'month' | 'custom'

const PRESETS: { value: Preset; label: string }[] = [
  { value: 'default', label: 'Last 4 + next 3 days' },
  { value: 'today', label: 'Today' },
  { value: 'next7', label: 'Next 7 days' },
  { value: 'last7', label: 'Last 7 days' },
  { value: 'last30', label: 'Last 30 days' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom dates' },
]

/** The window as ISO instants, `to` exclusive. Empty = the server's default (last 4 days and next 3). */
function windowFor(preset: Preset, custom: { from: string; to: string }): { from?: string; to?: string } {
  const now = new Date()
  const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
  const between = (from: Date, to: Date) => ({ from: from.toISOString(), to: to.toISOString() })
  switch (preset) {
    case 'today':
      return between(day(0), day(1))
    case 'next7':
      return between(day(0), day(7))
    case 'last7':
      return between(day(-6), day(1))
    case 'last30':
      return between(day(-29), day(1))
    case 'month':
      return between(new Date(now.getFullYear(), now.getMonth(), 1), new Date(now.getFullYear(), now.getMonth() + 1, 1))
    case 'custom': {
      if (!custom.from || !custom.to || custom.from > custom.to) return {}
      const end = new Date(`${custom.to}T00:00:00`)
      end.setDate(end.getDate() + 1)
      return between(new Date(`${custom.from}T00:00:00`), end)
    }
    default:
      return {}
  }
}

interface ListRow {
  id: string
  title: string
  detail: string
  right?: string
  to: string | null
  late?: boolean
}

const tint = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`

interface Summary {
  key: string
  title: string
  /** Short name under the number on the tile. */
  short: string
  icon: LucideIcon
  color: string
  count: string | number
  to: string
  query: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }
  rows: ListRow[]
  emptyText: string
}

const shown = (s: Summary) => (s.query.isLoading ? '…' : s.query.isError ? '–' : s.count)

function SummaryTile({ item, selected, onSelect }: { item: Summary; selected: boolean; onSelect: () => void }) {
  const Icon = item.icon
  const value = shown(item)
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className="flex min-w-0 flex-col items-center gap-1 rounded-2xl border-2 px-1 py-2.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      style={{ background: tint(item.color, selected ? 16 : 7), borderColor: selected ? item.color : 'transparent' }}
    >
      <Icon size={18} aria-hidden style={{ color: item.color }} />
      <span className={cn('max-w-full truncate font-mono-num font-semibold leading-tight tracking-[-0.02em] text-[var(--text-h)]', String(value).length > 7 ? 'text-[15px]' : 'text-[20px]')}>{value}</span>
      <span className="max-w-full truncate text-[11.5px] font-medium text-[var(--text-h)]">{item.short}</span>
    </button>
  )
}

/** The records behind the chosen tile. */
function SummaryList({ item }: { item: Summary }) {
  return (
    <section aria-label={item.title} className="overflow-hidden rounded-2xl bg-[var(--surface)] ring-1 ring-[var(--border)]">
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3.5 py-2" style={{ background: tint(item.color, 8) }}>
        <h2 className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[var(--text-h)]">{item.title}</h2>
        <Link to={item.to} className="flex min-h-9 shrink-0 items-center gap-1 text-[12.5px] font-semibold text-[var(--accent-strong)]">
          View all
          <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
      <QueryState query={item.query} empty={item.rows.length === 0 ? item.emptyText : null}>
        <ul className="divide-y divide-[var(--border)]">
          {item.rows.slice(0, 5).map((row) => {
            const body = (
              <>
                <span className="h-8 w-1 shrink-0 rounded-full" style={{ background: row.late ? 'var(--error)' : item.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-medium text-[var(--text-h)]">{row.title}</span>
                  <span className={cn('block truncate text-[12px]', row.late ? 'font-medium text-[var(--error)]' : 'text-[var(--text-muted)]')}>{row.detail}</span>
                </span>
                {row.right && <span className="shrink-0 font-mono-num text-[13px] font-semibold text-[var(--text-h)]">{row.right}</span>}
                {row.to && <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--text-muted)]" />}
              </>
            )
            const classes = 'flex items-center gap-2.5 px-3 py-2'
            return (
              <li key={row.id}>
                {row.to ? (
                  <Link to={row.to} className={cn(classes, 'hover:bg-[var(--surface-hover)]')}>
                    {body}
                  </Link>
                ) : (
                  <div className={classes}>{body}</div>
                )}
              </li>
            )
          })}
        </ul>
      </QueryState>
    </section>
  )
}

const join = (...parts: (string | null | undefined)[]) => parts.filter(Boolean).join(' · ')
const contactLink = (leadId: string | null) => (leadId ? `/contacts/${leadId}` : null)

export function BusinessOverviewPage() {
  const [preset, setPreset] = useState<Preset>('default')
  const [pickingDates, setPickingDates] = useState(false)
  const [openKey, setOpenKey] = useState('followups')
  const [custom, setCustom] = useState(() => ({ from: toDay(new Date()), to: toDay(new Date()) }))
  // Memoised so the query key stays the same between renders.
  const range = useMemo(() => windowFor(preset, custom), [preset, custom])
  const summary = useDashboardSummary(range)
  const tickets = useOpenTickets()
  const publicTickets = usePublicTickets()
  const cards = summary.data?.cards
  // The time the page was opened; good enough to mark what is late.
  const [now] = useState(() => Date.now())
  const late = (iso: string | null) => !!iso && new Date(iso).getTime() < now

  const leadRows = (rows: NonNullable<typeof cards>['recent_leads']['recent'] | undefined): ListRow[] =>
    (rows ?? []).map((r) => ({ id: r.id, title: r.contact_name, detail: join(r.contact_phone, r.assignee_name, formatDate(r.created_at)), to: contactLink(r.lead_id) }))

  const items: Summary[] = [
    {
      key: 'followups', title: 'Follow-ups pending', short: 'Follow-ups', icon: CalendarClock, color: '#d97706', to: '/followups', query: summary,
      count: cards?.followups.pending ?? 0,
      emptyText: 'No follow-ups in these dates.',
      rows: (cards?.followups.recent ?? []).map((r) => ({ id: r.id, title: r.contact_name, detail: join(formatDate(r.scheduled_date), r.assignee_name), to: contactLink(r.lead_id), late: late(r.scheduled_date) })),
    },
    {
      key: 'meetings', title: 'Meetings upcoming', short: 'Meetings', icon: CalendarCheck, color: '#2563eb', to: '/meetings', query: summary,
      count: cards?.meetings.upcoming ?? 0,
      emptyText: 'No meetings in these dates.',
      rows: (cards?.meetings.recent ?? []).map((r) => ({ id: r.id, title: r.contact_name, detail: join(formatDate(r.scheduled_at), r.assignee_name), to: `/meetings/${r.id}` })),
    },
    {
      key: 'tasks', title: 'Tasks open', short: 'Tasks', icon: ListChecks, color: '#16a36a', to: '/tasks', query: summary,
      count: cards?.tasks.open ?? 0,
      emptyText: 'No tasks in these dates.',
      rows: (cards?.tasks.recent ?? []).map((r) => ({ id: r.id, title: r.title, detail: join(r.deadline ? `Due ${formatDate(r.deadline)}` : 'No deadline', r.assignee_name), to: `/tasks/${r.id}`, late: late(r.deadline) })),
    },
    {
      key: 'tickets', title: 'Tickets open', short: 'Tickets', icon: LifeBuoy, color: '#dc2626', to: '/tickets', query: tickets,
      count: tickets.data?.total ?? 0,
      emptyText: 'No open tickets.',
      rows: (tickets.data?.items ?? []).map((t) => ({ id: t.id, title: t.subject, detail: join(`TKT-${String(t.number).padStart(4, '0')}`, t.assigned_to_name ?? 'Not assigned', formatDate(t.created_at)), to: `/tickets/${t.id}` })),
    },
    {
      key: 'public', title: 'Public tickets', short: 'Public', icon: Globe, color: '#1e86b0', to: '/tickets', query: publicTickets,
      count: publicTickets.data?.active ?? 0,
      emptyText: 'No public tickets waiting.',
      rows: (publicTickets.data?.latest ?? []).map((t) => ({ id: t.id, title: t.subject, detail: join(t.ticket_number, t.customer_name, t.assigned ? 'Assigned' : 'Not assigned'), to: `/tickets/${t.id}` })),
    },
    {
      key: 'deals', title: 'Open deals', short: 'Deals', icon: Handshake, color: '#9333ea', to: '/deals', query: summary,
      count: cards?.deals.open ?? 0,
      emptyText: 'No deals in these dates.',
      rows: (cards?.deals.recent ?? []).map((r) => ({ id: r.id, title: r.deal_name, detail: join(r.contact_name, r.status, r.assignee_name), right: rupees(r.amount), to: contactLink(r.lead_id) })),
    },
    { key: 'recent', title: 'Recent leads', short: 'New leads', icon: UserPlus, color: '#db2777', to: '/contacts', query: summary, count: cards?.recent_leads.total ?? 0, emptyText: 'No new leads in these dates.', rows: leadRows(cards?.recent_leads.recent) },
    { key: 'untouched', title: 'Untouched leads', short: 'Untouched', icon: UserX, color: '#ea580c', to: '/contacts', query: summary, count: cards?.untouched_leads.total ?? 0, emptyText: 'No untouched leads.', rows: leadRows(cards?.untouched_leads.recent) },
    {
      key: 'payments', title: 'Payments this month', short: 'Payments', icon: Wallet, color: '#0d9488', to: '/payments', query: summary,
      count: rupees(cards?.payments.month_total ?? 0),
      emptyText: 'No payments this month.',
      rows: (cards?.payments.recent ?? []).map((r) => ({
        id: r.id,
        title: r.contact_name,
        detail: join(formatDate(r.payment_date), r.kind === 'refund' ? 'Refund' : r.mop, r.assignee_name),
        right: `${r.kind === 'refund' ? '−' : ''}${rupees(r.amount)}`,
        to: contactLink(r.lead_id),
      })),
    },
  ]
  const open = items.find((i) => i.key === openKey) ?? items[0]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-3 pb-8 pt-3 md:px-6">
        <button
          type="button"
          onClick={() => setPickingDates(true)}
          className="flex min-h-11 items-center gap-2.5 self-stretch rounded-full bg-[var(--surface)] px-4 text-left ring-1 ring-[var(--border)] sm:w-72 sm:self-start"
        >
          <CalendarDays size={17} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--text-h)]">{PRESETS.find((p) => p.value === preset)?.label}</span>
          <ChevronDown size={16} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
        </button>
        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2 sm:w-80">
            <CalendarField label="From" value={custom.from} onChange={(from) => setCustom((c) => ({ ...c, from }))} />
            <CalendarField label="To" value={custom.to} onChange={(to) => setCustom((c) => ({ ...c, to }))} />
          </div>
        )}
        {preset === 'custom' && custom.from > custom.to && <p className="text-[12px] text-[var(--error)]">The start day is after the end day, so the default dates are shown.</p>}

        <div className="grid grid-cols-3 gap-2 lg:grid-cols-9">
          {items.map((item) => (
            <SummaryTile key={item.key} item={item} selected={item.key === open.key} onSelect={() => setOpenKey(item.key)} />
          ))}
        </div>
        <SummaryList item={open} />

        <section aria-label="Targets and growth" className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <TargetAchievedWidget />
          <SubscriberGrowthWidget />
          </div>
        </section>
      </div>
      <Dialog open={pickingDates} onClose={() => setPickingDates(false)} variant="sheet" className="sm:max-w-sm">
        <Dialog.Header>
          <Dialog.Title>Show dates</Dialog.Title>
          <Dialog.CloseButton onClose={() => setPickingDates(false)} />
        </Dialog.Header>
        <Dialog.Body>
          <ul className="space-y-1">
            {PRESETS.map((p) => (
              <li key={p.value}>
                <button
                  type="button"
                  aria-pressed={preset === p.value}
                  onClick={() => {
                    setPreset(p.value)
                    setPickingDates(false)
                  }}
                  className={cn('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px]', preset === p.value ? 'bg-[var(--accent-bg)] font-semibold text-[var(--accent-strong)]' : 'text-[var(--text-h)] hover:bg-[var(--surface-hover)]')}
                >
                  <span className="flex-1">{p.label}</span>
                  {preset === p.value && <Check size={16} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </Dialog.Body>
      </Dialog>
    </div>
  )
}
