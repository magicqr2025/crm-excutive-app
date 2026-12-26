import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Clock, Copy, Filter, Inbox, LifeBuoy, MoreVertical, Plus, Share2, Sparkles, User, UserX, type LucideIcon } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { useSchedulingProfile, useStaffList, useTicketMasters, useTicketPublicLink, useTicketSummary, useTicketsPage } from '@/api/queries'
import { useToast } from '@/components/ui/useToast'
import { copyText, shareLink } from '@/lib/share'
import { publicBookingOrigin } from '@/features/meetings/schedulingUi'
import type { Ticket, TicketPriority, TicketStatusFilter, TicketType } from '@/api/ticketsApi'
import { useCan } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import {
  SELECT_CLASS,
  TICKET_PRIORITY_LABEL,
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_TONE,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_TONE,
  TICKET_TYPE_LABEL,
  TICKET_TYPE_OPTIONS,
  TICKET_TYPE_TONE,
  ticketNumber,
  timeAgo,
} from './ticketUi'

const STATUS_TABS: { value: TicketStatusFilter | 'all'; label: string }[] = [
  { value: 'active', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'declined', label: 'Declined' },
  { value: 'all', label: 'All' },
]

interface Filters {
  status: TicketStatusFilter | 'all'
  priority: TicketPriority | ''
  ticketType: TicketType | ''
  categoryId: string
  assigneeId: string
  age: 'new' | 'old' | ''
}

const DEFAULT_FILTERS: Filters = { status: 'active', priority: '', ticketType: '', categoryId: '', assigneeId: '', age: '' }

interface Card {
  label: string
  sub: string
  value: number | undefined
  icon: LucideIcon
  tone: string
  /** What tapping the card narrows the list to. */
  filters: Partial<Filters>
}

const sameFilters = (f: Filters, patch: Partial<Filters>) => (Object.keys(DEFAULT_FILTERS) as (keyof Filters)[]).every((k) => f[k] === (patch[k] ?? DEFAULT_FILTERS[k]) || (patch[k] === undefined && k === 'status' && f.status === 'all'))

const PRIORITY_COLOR: Record<string, string> = { error: 'var(--error)', warning: 'var(--warning)', success: 'var(--success)', accent: 'var(--accent)', neutral: 'var(--text-muted)' }

function TicketRow({ ticket: t, onOpen }: { ticket: Ticket; onOpen: () => void }) {
  const about = [t.category_name, t.product_name, t.contact_name ?? t.customer_name].filter(Boolean).join(' · ')
  const color = PRIORITY_COLOR[TICKET_PRIORITY_TONE[t.priority] ?? 'neutral']
  return (
    <button type="button" onClick={onOpen} className="block w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left shadow-[var(--shadow-sm)] hover:bg-[var(--surface-hover)]">
      <span className="flex items-start gap-2.5">
        <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
          <LifeBuoy size={18} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2 text-[11.5px] text-[var(--text-muted)]">
            <span className="font-semibold tabular-nums">{ticketNumber(t.number)}</span>
            <span className="shrink-0">{timeAgo(t.created_at)}</span>
          </span>
          <span className="line-clamp-2 text-[14px] font-semibold text-[var(--text-h)]">{t.subject}</span>
          {about && <span className="block truncate text-[12px] text-[var(--text-muted)]">{about}</span>}
        </span>
      </span>
      <span className="mt-2 flex flex-wrap items-center gap-1.5">
        <Badge tone={TICKET_STATUS_TONE[t.status]}>{TICKET_STATUS_LABEL[t.status]}</Badge>
        <Badge tone={TICKET_PRIORITY_TONE[t.priority]}>{TICKET_PRIORITY_LABEL[t.priority]}</Badge>
        <Badge tone={TICKET_TYPE_TONE[t.ticket_type]}>{TICKET_TYPE_LABEL[t.ticket_type]}</Badge>
      </span>
      <span className="mt-2 flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
        <User size={12} aria-hidden className="shrink-0" />
        <span className="truncate">
          {t.assigned_to_name ?? 'Unassigned'}
          {t.raised_by_name || t.raised_via_api ? ` · Raised by ${t.raised_by_name ?? 'API'}` : ''}
        </span>
      </span>
    </button>
  )
}

export function TicketsPage() {
  const navigate = useNavigate()
  const canAdd = useCan('tickets', 'add')
  const { show } = useToast()
  const { data: ticketLink } = useTicketPublicLink()
  const { data: profile } = useSchedulingProfile()
  // The page customers use to raise a ticket without logging in, on this business's own domain.
  const publicUrl = ticketLink ? `${publicBookingOrigin(profile?.public_host)}/public/${ticketLink.slug}/ticket` : null
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS)
  const [search, setSearch] = useState('')
  const [showFilters, setShowFilters] = useState(false)
  const [menu, setMenu] = useState(false)

  const { data: summary, isLoading: loadingSummary } = useTicketSummary()
  const { data: categories = [] } = useTicketMasters('categories')
  const { data: staff = [] } = useStaffList()
  const { items: tickets, total, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useTicketsPage({
    search: search || undefined,
    status: filters.status === 'all' ? undefined : filters.status,
    priority: filters.priority || undefined,
    ticketType: filters.ticketType || undefined,
    categoryId: filters.categoryId || undefined,
    assigneeId: filters.assigneeId || undefined,
    age: filters.age || undefined,
  })

  async function copyLink() {
    if (!publicUrl) return
    show(await copyText(publicUrl) ? { title: 'Ticket link copied', tone: 'success' } : { title: 'Could not copy the link', tone: 'error' })
  }

  async function shareTicketLink() {
    if (!publicUrl) return
    const result = await shareLink({ title: 'Raise a ticket', text: 'Raise a support ticket here:', url: publicUrl })
    if (result === 'copied') show({ title: 'Sharing is not available here, so the link was copied', tone: 'success' })
    else if (result === 'failed') show({ title: 'Could not share the link', tone: 'error' })
  }

  const patch = (next: Partial<Filters>) => setFilters((f) => ({ ...f, ...next }))
  const picked = [filters.ticketType, filters.categoryId, filters.priority, filters.assigneeId].filter(Boolean).length
  // A card narrows the list to its slice; tapping the same card again goes back to the default view.
  const pick = (card: Partial<Filters>) => setFilters(sameFilters(filters, card) ? DEFAULT_FILTERS : { ...DEFAULT_FILTERS, status: 'all', ...card })

  const cards: Card[] = [
    { label: 'Open', sub: 'Open, in progress or on hold', value: summary?.active, icon: Inbox, tone: 'bg-[var(--accent-bg)] text-[var(--accent-strong)]', filters: { status: 'active' } },
    { label: 'New', sub: `Last ${summary?.new_window_hours ?? 24} hours`, value: summary?.new_tickets, icon: Sparkles, tone: 'bg-[var(--success-bg)] text-[var(--success)]', filters: { age: 'new' } },
    { label: 'Old', sub: `Open after ${summary?.old_after_days ?? 7} days`, value: summary?.old_tickets, icon: Clock, tone: 'bg-[var(--warning-bg)] text-[var(--warning)]', filters: { age: 'old' } },
    { label: 'Unassigned', sub: 'Nobody is on it', value: summary?.unassigned, icon: UserX, tone: 'bg-[var(--error-bg)] text-[var(--error)]', filters: { assigneeId: 'unassigned', status: 'active' } },
    { label: 'Closed', sub: 'Finished', value: summary?.by_status.closed, icon: CheckCircle2, tone: 'bg-[var(--surface-hover)] text-[var(--text-muted)]', filters: { status: 'closed' } },
  ]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Tickets" />
      <div className="mx-auto w-full max-w-3xl space-y-3 p-3 sm:p-4">
        {/* One row: search, filters, new ticket, and the customer link. */}
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Number, subject or customer…" />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label={picked ? `Filters, ${picked} on` : 'Filters'}
            className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full', showFilters || picked ? 'bg-[var(--accent)] text-white' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]')}
          >
            <Filter size={18} />
            {picked > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--error)] px-1 text-[11px] font-bold leading-5 text-white">{picked}</span>}
          </button>
          {canAdd && (
            <button type="button" onClick={() => navigate('/tickets/new')} aria-label="New ticket" title="New ticket" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
              <Plus size={20} />
            </button>
          )}
          <div className="relative shrink-0">
            <button type="button" aria-label="Customer ticket link" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="flex h-11 w-8 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
              <MoreVertical size={20} />
            </button>
            {menu && (
              <>
                <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="fixed inset-0 z-20 cursor-default" />
                <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg">
                  {[
                    { label: 'Copy ticket link', icon: Copy, run: copyLink },
                    { label: 'Share ticket link', icon: Share2, run: shareTicketLink },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={!publicUrl}
                      onClick={() => {
                        setMenu(false)
                        void item.run()
                      }}
                      className="flex h-11 w-full items-center gap-2.5 px-3.5 text-[13.5px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-50"
                    >
                      <item.icon size={16} /> {item.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        {showFilters && (
          <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Filter by type" value={filters.ticketType} onChange={(e) => patch({ ticketType: e.target.value as TicketType | '' })} className={SELECT_CLASS}>
                <option value="">All types</option>
                {TICKET_TYPE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by category" value={filters.categoryId} onChange={(e) => patch({ categoryId: e.target.value })} className={SELECT_CLASS}>
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by priority" value={filters.priority} onChange={(e) => patch({ priority: e.target.value as TicketPriority | '' })} className={SELECT_CLASS}>
                <option value="">All priorities</option>
                {TICKET_PRIORITY_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
              <select aria-label="Filter by assignee" value={filters.assigneeId} onChange={(e) => patch({ assigneeId: e.target.value })} className={SELECT_CLASS}>
                <option value="">Anyone</option>
                <option value="unassigned">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.user_id} value={s.user_id}>
                    {`${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || s.user_id}
                  </option>
                ))}
              </select>
            </div>
            {summary && (
              <div>
                <p className="mb-1.5 text-[11.5px] font-semibold text-[var(--text-muted)]">Open by priority</p>
                <div className="flex flex-wrap gap-1.5">
                  {TICKET_PRIORITY_OPTIONS.map((o) => {
                    const on = filters.priority === o.value
                    return (
                      <button
                        key={o.value}
                        type="button"
                        aria-pressed={on}
                        onClick={() => patch({ status: 'active', priority: on ? '' : o.value })}
                        className={cn('h-8 rounded-full border px-3 text-[12.5px] font-medium', on ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] text-[var(--text-h)]')}
                      >
                        {o.label} <span className="font-semibold tabular-nums">{summary.active_by_priority[o.value] ?? 0}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-5 gap-1.5">
          {cards.map((c) => {
            const selected = sameFilters(filters, c.filters)
            return (
              <button
                key={c.label}
                type="button"
                aria-pressed={selected}
                title={c.sub}
                onClick={() => pick(c.filters)}
                className={cn('flex min-w-0 flex-col items-center gap-1 rounded-2xl border px-0.5 py-2', selected ? 'border-[var(--accent)] bg-[var(--accent-bg)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)] bg-[var(--surface)]')}
              >
                <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', c.tone)}>
                  <c.icon size={14} />
                </span>
                <span className="text-[17px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{loadingSummary ? '–' : (c.value ?? 0)}</span>
                <span className="max-w-full truncate text-[11px] font-semibold text-[var(--text-h)]">{c.label}</span>
              </button>
            )
          })}
        </div>

        <div role="tablist" aria-label="Ticket status" className="grid grid-cols-5 border-b border-[var(--border)]">
          {STATUS_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={filters.status === t.value}
              onClick={() => patch({ status: t.value })}
              className={cn('-mb-px h-10 whitespace-nowrap border-b-2 text-[12.5px] font-semibold', filters.status === t.value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
            >
              {t.label}
            </button>
          ))}
        </div>

        <p className="text-[12.5px] font-medium text-[var(--text-muted)]">
          {total} ticket{total === 1 ? '' : 's'}
        </p>

        {isLoading ? (
          <PageLoader />
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center text-[var(--text-muted)]">
            <LifeBuoy size={24} />
            <p className="text-[13.5px] font-medium text-[var(--text-h)]">No tickets found</p>
            <p className="max-w-xs text-[12.5px]">{canAdd ? 'Raise a ticket to report an issue, an error, or ask for a feature.' : 'Nothing matches these filters.'}</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {tickets.map((t) => (
              <TicketRow key={t.id} ticket={t} onOpen={() => navigate(`/tickets/${t.id}`)} />
            ))}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
    </div>
  )
}
