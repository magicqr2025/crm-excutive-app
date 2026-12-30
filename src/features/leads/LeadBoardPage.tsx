import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightLeft, Check, Filter, KanbanSquare, User } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Avatar } from '@/components/ui/Avatar'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { SearchBox } from '@/components/ui/SearchBox'
import { useToast } from '@/components/ui/useToast'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { useLeadStageTypes, useLeadStatuses, useMyLeadCampaigns, useStaffList, useUpdateLead } from '@/api/queries'
import { fetchLeadStageCounts, fetchLeadsPage, type CrmLead, type CrmLeadStatus } from '@/api/crmApi'
import { useAuthStore, useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'

const COLUMN_PAGE = 30
const NO_STATUS = 'none'
const NO_STATUS_COLOR = '#8c94a3'
const SELECT_CLASS = 'h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)]'

interface Column {
  id: string
  name: string | null
  label: string
  color: string
}

function LeadCard({ lead, onOpen, onMove }: { lead: CrmLead; onOpen: () => void; onMove: () => void }) {
  const pipelines = lead.lead_campaigns.map((c) => c.name)
  return (
    <div className="flex items-start gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-[var(--shadow-sm)]">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <span className="flex items-center gap-2">
          <Avatar name={lead.contact_name ?? 'Unknown'} size={34} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13.5px] font-semibold text-[var(--text-h)]">{lead.contact_name ?? 'Unknown contact'}</span>
            <span className="block truncate font-mono-num text-[11.5px] text-[var(--text-muted)]">{lead.contact_phone ?? '—'}</span>
          </span>
        </span>
        {(pipelines.length > 0 || lead.assign_staff_name) && (
          <span className="mt-2 flex flex-wrap gap-1 text-[11px] font-medium text-[var(--text-h)]">
            {pipelines.length > 0 && (
              <span className="flex max-w-full items-center gap-1 rounded-full bg-[var(--accent-bg)] px-2 py-0.5 text-[var(--accent-strong)]">
                <Filter size={10} aria-hidden className="shrink-0" />
                <span className="truncate">{pipelines.join(' · ')}</span>
              </span>
            )}
            {lead.assign_staff_name && (
              <span title="Assigned to" className="flex max-w-full items-center gap-1 rounded-full bg-[var(--surface-hover)] px-2 py-0.5">
                <User size={10} aria-hidden className="shrink-0" />
                <span className="truncate">{lead.assign_staff_name}</span>
              </span>
            )}
          </span>
        )}
      </button>
      <button type="button" onClick={onMove} aria-label={`Move ${lead.contact_name ?? 'lead'} to another status`} title="Move to…" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
        <ArrowRightLeft size={15} />
      </button>
    </div>
  )
}

/** What every column asks the server for, apart from its own status. */
interface BoardQuery {
  staffId: string
  allStaff: boolean
  unassigned: boolean
  search: string
  campaignId: string
}

const fetchColumn = (q: BoardQuery, page: number, perPage: number, filters: { leadStatusId?: string; stageId?: string }) =>
  fetchLeadsPage({
    staffId: q.staffId,
    allStaff: q.allStaff,
    unassigned: q.unassigned,
    search: q.search,
    page,
    perPage,
    filters: { ...filters, campaignId: q.campaignId || undefined },
  })

/** One status column: its own leads, a page at a time. */
function BoardColumn({ column, query, onOpen, onMove }: { column: Column; query: BoardQuery; onOpen: (lead: CrmLead) => void; onMove: (lead: CrmLead) => void }) {
  // A column asks for its leads only once it is on screen or next to it: a business can have dozens
  // of statuses, and asking for all of them at once leaves the last ones waiting in a queue.
  const ref = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), {
      root: el.closest('[data-board]'),
      rootMargin: '0px 320px',
    })
    watcher.observe(el)
    return () => watcher.disconnect()
  }, [seen])

  const list = useInfiniteQuery({
    enabled: seen,
    queryKey: ['my-leads', 'board', column.id, query],
    queryFn: ({ pageParam }) => fetchColumn(query, pageParam, COLUMN_PAGE, { leadStatusId: column.id }),
    initialPageParam: 1,
    getNextPageParam: (last, pages) => (pages.length < last.totalPages ? pages.length + 1 : undefined),
  })
  const items = list.data?.pages.flatMap((p) => p.items) ?? []
  const total = list.data?.pages[0]?.total

  return (
    <section ref={ref} className="flex h-full w-[82vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-t-4 border-[var(--border)] bg-[var(--surface-hover)]" style={{ borderTopColor: column.color }}>
      <header className="flex shrink-0 items-center gap-2 px-3 py-2" style={{ background: `color-mix(in srgb, ${column.color} 12%, var(--surface))` }}>
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: column.color }} />
        <h2 className="min-w-0 flex-1 truncate text-[13px] font-semibold text-[var(--text-h)]">{column.label}</h2>
        <span className="min-w-6 rounded-full px-2 py-0.5 text-center text-[11.5px] font-bold tabular-nums text-white" style={{ background: column.color }}>
          {total?.toLocaleString() ?? '…'}
        </span>
      </header>
      <div className="scrollbar-thin min-h-0 flex-1 space-y-2 overflow-y-auto p-2">
        {list.isPending ? (
          <PageLoader />
        ) : list.isError && items.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-[var(--error)]">Could not load these leads</p>
        ) : items.length === 0 ? (
          <p className="py-6 text-center text-[12px] text-[var(--text-muted)]">No leads</p>
        ) : (
          items.map((lead) => <LeadCard key={lead.id} lead={lead} onOpen={() => onOpen(lead)} onMove={() => onMove(lead)} />)
        )}
        {list.hasNextPage && (
          <button
            type="button"
            onClick={() => void list.fetchNextPage()}
            disabled={list.isFetchingNextPage}
            className="h-10 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] text-[12.5px] font-semibold text-[var(--accent-strong)] disabled:opacity-60"
          >
            {list.isFetchingNextPage ? 'Loading…' : 'Load more'}
          </button>
        )}
      </div>
    </section>
  )
}

/** Your leads as columns, one per lead status. Swipe sideways between columns; tap "Move to…" to change a lead's status. */
export function LeadBoardPage() {
  const navigate = useNavigate()
  const { show } = useToast()
  const seesAll = useIsAdminOrManager()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { data: statuses = [], isLoading: loadingStatuses } = useLeadStatuses()
  const { data: stageTypes = [] } = useLeadStageTypes()
  const { data: staff = [] } = useStaffList()
  const updateLead = useUpdateLead()

  const [search, setSearch] = useState('')
  const [stageId, setStageId] = useState<string | null>(null)
  const [pipelineId, setPipelineId] = useState('')
  const [staffId, setStaffId] = useState('')
  const [moving, setMoving] = useState<CrmLead | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  const { data: pipelines = [] } = useMyLeadCampaigns()
  const query = useMemo<BoardQuery>(() => {
    const person = seesAll && staffId && staffId !== NO_STATUS ? staffId : ''
    return { staffId: person || userId, allStaff: !person, unassigned: seesAll && staffId === NO_STATUS, search: search.trim(), campaignId: pipelineId }
  }, [seesAll, staffId, userId, search, pipelineId])

  const sortedStatuses = useMemo(
    () =>
      statuses
        .filter((s) => !stageId || s.stage_id === stageId)
        .slice()
        .sort((a, b) => Number(a.stage_id) - Number(b.stage_id) || (a.sequence ?? 0) - (b.sequence ?? 0)),
    [statuses, stageId],
  )

  const columns = useMemo<Column[]>(
    () => [
      ...(stageId ? [] : [{ id: NO_STATUS, name: null, label: 'No status', color: NO_STATUS_COLOR }]),
      ...sortedStatuses.map((s) => ({ id: s.id, name: s.lead_status, label: s.lead_status, color: s.color ?? NO_STATUS_COLOR })),
    ],
    [sortedStatuses, stageId],
  )

  function moveTo(lead: CrmLead, status: CrmLeadStatus) {
    setMoving(null)
    if (lead.lead_status === status.lead_status) return
    updateLead.mutate(
      { id: lead.id, patch: { lead_status_id: status.id } },
      {
        onSuccess: () => show({ title: `Moved to ${status.lead_status}`, tone: 'success' }),
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not move the lead', tone: 'error' }),
      },
    )
  }

  const hasFilters = search !== '' || pipelineId !== '' || staffId !== ''
  const pickedFilters = [pipelineId, staffId].filter(Boolean).length
  // The numbers on the stage buttons, all in one request.
  const counts = useQuery({
    queryKey: ['my-leads', 'board-count', query],
    queryFn: () =>
      fetchLeadStageCounts({ staffId: query.staffId, allStaff: query.allStaff, unassigned: query.unassigned, search: query.search, filters: { campaignId: query.campaignId || undefined } }),
  })
  const inStage = (id: string | null) => (counts.data ? (id === null ? counts.data.total : (counts.data.stages[id] ?? 0)) : undefined)
  const everything = useQuery({
    // Only the "of N" shown while filtering needs it.
    enabled: hasFilters,
    queryKey: ['my-leads', 'board-count', 'everything', userId],
    queryFn: () => fetchColumn({ staffId: userId, allStaff: true, unassigned: false, search: '', campaignId: '' }, 1, 1, {}),
  })
  const shown = inStage(null)

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <PageHeader title="Lead Board" />
      <div className="shrink-0 space-y-2 px-3 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search name, phone or email…" />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            aria-label={pickedFilters ? `Filters, ${pickedFilters} on` : 'Filters'}
            className={cn('relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full', showFilters || pickedFilters ? 'bg-[var(--accent)] text-white' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]')}
          >
            <Filter size={18} />
            {pickedFilters > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--error)] px-1 text-[11px] font-bold leading-5 text-white">{pickedFilters}</span>}
          </button>
        </div>
        {showFilters && (
          <div className={cn('grid gap-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2', seesAll ? 'grid-cols-2' : 'grid-cols-1')}>
            <select aria-label="Pipeline" value={pipelineId} onChange={(e) => setPipelineId(e.target.value)} className={SELECT_CLASS}>
              <option value="">All pipelines</option>
              {pipelines.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            {seesAll && (
              <select aria-label="Assigned staff" value={staffId} onChange={(e) => setStaffId(e.target.value)} className={SELECT_CLASS}>
                <option value="">All staff</option>
                <option value={NO_STATUS}>Unassigned</option>
                {staff.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {`${m.first_name ?? ''} ${m.last_name ?? ''}`.trim() || m.user_id}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-0.5" role="tablist" aria-label="Stage">
          {[{ id: null as string | null, label: 'All stages' }, ...stageTypes.map((s) => ({ id: s.id as string | null, label: s.lead_stage }))].map((s) => (
            <button
              key={s.id ?? 'all'}
              type="button"
              role="tab"
              aria-selected={stageId === s.id}
              onClick={() => setStageId(s.id)}
              className={cn(
                'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 text-[13px] font-semibold',
                stageId === s.id ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
              )}
            >
              {s.label}
              <span className={cn('rounded-full px-1.5 text-[11px] tabular-nums', stageId === s.id ? 'bg-white/25' : 'bg-[var(--surface-hover)]')}>{inStage(s.id) ?? '…'}</span>
            </button>
          ))}
        </div>
        <p className="text-[12px] font-medium text-[var(--text-muted)]">
          {shown?.toLocaleString() ?? '…'}
          {hasFilters && everything.data ? ` of ${everything.data.total.toLocaleString()}` : ''} lead{shown === 1 ? '' : 's'} · swipe for more columns
        </p>
      </div>

      <div data-board className="min-h-0 flex-1 overflow-x-auto px-3 pb-3 pt-2 sm:px-4">
        {loadingStatuses ? (
          <PageLoader />
        ) : statuses.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-[var(--text-muted)]">
            <KanbanSquare size={24} />
            <p className="text-[13.5px] font-medium text-[var(--text-h)]">No lead statuses yet</p>
            <p className="max-w-xs text-[12.5px]">An admin adds lead statuses in the admin app. They become the board's columns.</p>
          </div>
        ) : (
          <div className="flex h-full snap-x snap-mandatory gap-3">
            {columns.map((column) => (
              <BoardColumn key={column.id} column={column} query={query} onOpen={(lead) => navigate(`/contacts/${lead.id}`)} onMove={setMoving} />
            ))}
          </div>
        )}
      </div>

      <Dialog open={moving !== null} onClose={() => setMoving(null)}>
        <Dialog.Header>
          <Dialog.Title className="truncate">Move {moving?.contact_name ?? 'lead'}</Dialog.Title>
          <Dialog.CloseButton onClose={() => setMoving(null)} />
        </Dialog.Header>
        <Dialog.Body className="space-y-1.5">
          <p className="mb-2 text-[12.5px] text-[var(--text-muted)]">Currently: {moving?.lead_status ?? 'No status'}</p>
          {statuses
            .slice()
            .sort((a, b) => Number(a.stage_id) - Number(b.stage_id) || (a.sequence ?? 0) - (b.sequence ?? 0))
            .map((s, i, list) => {
              const current = moving?.lead_status === s.lead_status
              const stage = stageTypes.find((t) => t.id === s.stage_id)?.lead_stage
              return (
                <div key={s.id} className="space-y-1.5">
                  {stage && list[i - 1]?.stage_id !== s.stage_id && <p className="pt-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">{stage}</p>}
                  <button
                    type="button"
                    disabled={current || updateLead.isPending}
                    onClick={() => moving && moveTo(moving, s)}
                    className={cn(
                      'flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13.5px] font-medium',
                      current ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
                    )}
                  >
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color ?? NO_STATUS_COLOR }} />
                    <span className="min-w-0 flex-1 truncate">{s.lead_status}</span>
                    {current && <Check size={16} aria-label="Current" className="shrink-0" />}
                  </button>
                </div>
              )
            })}
        </Dialog.Body>
      </Dialog>
    </div>
  )
}
