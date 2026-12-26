import { PageLoader } from '@/components/ui/Spinner'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Clock, Filter, ListChecks, Phone, Plus, X } from 'lucide-react'
import { useCallLead } from '@/features/calling/useCallLead'
import { cn } from '@/lib/utils'
import { NO_DATE_RANGE, describeDateRange, type FollowupDateRange } from './followupDateFilter'
import { FollowupFilterDialog } from './FollowupFilterDialog'
import { CompleteFollowupDialog, RescheduleFollowupDialog } from './FollowupDialogs'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { RaisedBadge } from '@/components/shared/RaisePriority'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useAuthStore } from '@/store/useAuthStore'
import { useFollowupTabCounts, useMyFollowupsTabPage, useStaffList } from '@/api/queries'
import { staffName } from '@/features/meetings/meetingUi'
import type { CrmFollowup, FollowupTab } from '@/api/crmApi'
import { STATUS_LABEL, STATUS_TONE, formatDate, formatTime } from '@/lib/followupFormat'

export { STATUS_LABEL, STATUS_TONE, formatDate, formatTime }

const EMPTY: Record<FollowupTab, string> = {
  all: 'No follow-ups yet.',
  overdue: 'Nothing overdue. 🎉',
  today: 'Nothing due today.',
  upcoming: 'No upcoming follow-ups.',
  done: 'No completed follow-ups yet.',
}

// One box per tab, each with its count: tapping one opens that tab.
const CARDS: { value: FollowupTab; label: string; icon: ReactNode; color: string }[] = [
  { value: 'all', label: 'All', icon: <ListChecks size={15} />, color: 'var(--accent)' },
  { value: 'overdue', label: 'Overdue', icon: <AlertTriangle size={15} />, color: 'var(--error)' },
  { value: 'today', label: 'Today', icon: <CalendarClock size={15} />, color: '#d97706' },
  { value: 'upcoming', label: 'Upcoming', icon: <Clock size={15} />, color: '#0ea5e9' },
  { value: 'done', label: 'Done', icon: <CheckCircle2 size={15} />, color: 'var(--success)' },
]

// followup_date is a date-only IST value; open and before today's IST day = overdue.
function isOverdue(f: { followup_date: string; followup_status: string }): boolean {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  return f.followup_status !== '2' && f.followup_date.slice(0, 10) < today
}

export function FollowupsPage() {
  const navigate = useNavigate()
  const { startCall, isClaiming } = useCallLead()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  // Admins and managers see everyone's follow-ups; only admins may complete / reschedule someone else's (server rule).
  const allStaff = useAuthStore((st) => st.seesAll)
  const isAdmin = useAuthStore((st) => st.isAdmin)
  // Opens on Today, matching the Home tile's "N today".
  const [tab, setTab] = useState<FollowupTab>('today')
  const [search, setSearch] = useState('')
  const [dateRange, setDateRange] = useState<FollowupDateRange>(NO_DATE_RANGE)
  const [filterOpen, setFilterOpen] = useState(false)
  const filters = { search: search || undefined, dateFrom: dateRange.from || undefined, dateTo: dateRange.to || undefined }
  const dateActive = Boolean(dateRange.from || dateRange.to)
  const { items: followups, total, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useMyFollowupsTabPage(userId, tab, filters, allStaff)
  const { data: counts } = useFollowupTabCounts(userId, filters, allStaff)
  const { data: staff = [] } = useStaffList()
  // The follow-up a Complete / Reschedule dialog is open for.
  const [completing, setCompleting] = useState<CrmFollowup | null>(null)
  const [rescheduling, setRescheduling] = useState<CrmFollowup | null>(null)

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Follow-ups" />
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or phone…" />
          </div>
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label="Filter by due date"
            className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1', dateActive ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-[var(--accent-border)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}
          >
            <Filter size={17} />
            {dateActive && <span className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--error)]" />}
          </button>
          <button type="button" onClick={() => navigate('/followups/new')} aria-label="Create follow-up" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-sm">
            <Plus size={19} />
          </button>
        </div>
        <div className="grid grid-cols-5 gap-1.5 sm:gap-2" role="tablist">
          {CARDS.map((c) => (
            <button
              key={c.value}
              type="button"
              role="tab"
              aria-selected={tab === c.value}
              onClick={() => setTab(c.value)}
              className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-2xl bg-[var(--surface)] px-0.5 py-2', tab === c.value ? 'ring-2' : 'ring-1 ring-[var(--border)]')}
              style={tab === c.value ? ({ '--tw-ring-color': c.color, background: `color-mix(in oklab, ${c.color} 10%, var(--surface))` } as CSSProperties) : undefined}
            >
              <span style={{ color: c.color }} aria-hidden>
                {c.icon}
              </span>
              <span className="font-mono-num text-[18px] font-semibold leading-tight text-[var(--text-h)]">{counts ? counts[c.value] : '–'}</span>
              <span className="w-full truncate text-center text-[10.5px] font-medium text-[var(--text-h)] sm:text-[12px]">{c.label}</span>
            </button>
          ))}
        </div>
        {filterOpen && <FollowupFilterDialog value={dateRange} onApply={setDateRange} onClose={() => setFilterOpen(false)} />}
        {dateActive && (
          <div>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-bg)] py-1 pl-3 pr-1.5 text-[12px] font-medium text-[var(--accent-strong)]">
              {describeDateRange(dateRange)}
              <button type="button" aria-label="Clear the date filter" onClick={() => setDateRange(NO_DATE_RANGE)} className="rounded-full p-0.5 hover:bg-[var(--surface-hover)]">
                <X size={13} />
              </button>
            </span>
          </div>
        )}
        {search && !isLoading && (
          <p className="text-[12px] text-[var(--text-muted)]">
            {total} {total === 1 ? 'result' : 'results'} for “{search}”
          </p>
        )}
        {isLoading ? (
          <PageLoader />
        ) : followups.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
            {search ? `No results for “${search}”.` : dateActive ? 'No follow-ups in this date range.' : EMPTY[tab]}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {followups.map((f) => {
              const overdue = isOverdue(f)
              const isDone = f.followup_status === '2'
              const canAct = !isDone && (isAdmin || !f.assign_to_staff_id || f.assign_to_staff_id === userId)
              const ownerName = f.assign_to_staff_id ? (f.assign_to_staff_id === userId ? 'You' : staffName(staff, f.assign_to_staff_id)) : null
              const barBtn =
                'flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full text-[13px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60'
              // Same card language as Contacts (LeadCard): who + owner → status + due → full-width action bar.
              return (
              <div
                key={f.id}
                role="button"
                tabIndex={0}
                onClick={() => navigate(`/followups/${f.id}`)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') navigate(`/followups/${f.id}`)
                }}
                className={cn(
                  'flex h-full cursor-pointer flex-col gap-2.5 rounded-3xl bg-[var(--surface)] p-3.5 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none motion-reduce:hover:translate-y-0',
                  overdue ? 'ring-1 ring-[var(--error-border)]' : 'ring-1 ring-[var(--border)]',
                )}
              >
                <div className="flex items-start gap-3">
                  <Avatar name={f.contact_name ?? 'Unknown'} size={42} />
                  <div className="min-w-0 flex-1 pt-0.5">
                    <p className="truncate text-[15px] font-semibold leading-tight tracking-[-0.01em] text-[var(--text-h)]">{f.contact_name ?? 'Unknown'}</p>
                    <p className="mt-1 font-mono-num text-[12.5px] text-[var(--text-muted)]">{f.contact_phone ?? '—'}</p>
                  </div>
                  {/* Owner pill: only when the list shows everyone's follow-ups. */}
                  {allStaff && ownerName && (
                    <span
                      title={`Assigned to ${ownerName}`}
                      className="inline-flex max-w-[110px] shrink-0 items-center gap-1.5 rounded-full bg-[var(--surface-hover)] py-0.5 pl-0.5 pr-2.5 text-[11.5px] font-medium text-[var(--text-h)]"
                    >
                      <Avatar name={ownerName} size={20} />
                      <span className="truncate">{ownerName === 'You' ? 'You' : ownerName.split(' ')[0]}</span>
                    </span>
                  )}
                </div>
                {/* Status and when it's due. */}
                <div className="flex flex-wrap items-center gap-2 text-[12px]">
                  {f.raised ? <RaisedBadge raised={f.raised} /> : overdue ? <Badge tone="error">Overdue</Badge> : <Badge tone={STATUS_TONE[f.followup_status]}>{STATUS_LABEL[f.followup_status]}</Badge>}
                  <span className={cn('inline-flex items-center gap-1 font-mono-num', overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]')}>
                    <Clock size={12} className="shrink-0" />
                    {formatDate(f.followup_date)} · {formatTime(f.followup_time)}
                  </span>
                </div>
                {isDone && f.note && <p className="rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[12px] text-[var(--text-h)]">{f.note}</p>}
                {/* Action bar pinned to the bottom so every card's buttons line up. */}
                {canAct && (
                  <div className="mt-auto flex items-center gap-2">
                    {f.contact_phone && (
                      <button
                        type="button"
                        aria-label={`Call ${f.contact_name ?? f.contact_phone}`}
                        title={`Call ${f.contact_phone}`}
                        disabled={isClaiming}
                        onClick={(e) => {
                          e.stopPropagation()
                          // Dial, and open this follow-up on its call form so it's ready when the call ends.
                          // The list rows carry no lead id (the details page loads it); a follow-up always
                          // has an owner, so there is nothing to claim here.
                          startCall({
                            leadId: f.lead_id ?? null,
                            phone: f.contact_phone,
                            assignToStaffId: f.assign_to_staff_id,
                            onDial: () => navigate(`/followups/${f.id}?call=1`),
                          })
                        }}
                        className={cn(barBtn, 'bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)] focus-visible:outline-[var(--accent)]')}
                      >
                        <Phone size={14} /> Call
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label="Reschedule"
                      onClick={(e) => {
                        e.stopPropagation()
                        setRescheduling(f)
                      }}
                      className={cn(barBtn, 'bg-[var(--surface-hover)] text-[var(--text-h)] hover:bg-[var(--border)] focus-visible:outline-[var(--accent)]')}
                    >
                      <CalendarClock size={14} className="shrink-0" /> <span className="truncate max-[380px]:hidden">Reschedule</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setCompleting(f)
                      }}
                      className={cn(barBtn, 'bg-[var(--success-bg)] text-[var(--success)] hover:bg-[var(--success)] hover:text-white focus-visible:outline-[var(--success)]')}
                    >
                      <Check size={14} className="shrink-0" /> <span className="truncate">Complete</span>
                    </button>
                  </div>
                )}
              </div>
              )
            })}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
      <CompleteFollowupDialog followup={completing} onClose={() => setCompleting(null)} />
      <RescheduleFollowupDialog followup={rescheduling} onClose={() => setRescheduling(null)} />
    </div>
  )
}
