import { useEffect, useMemo, useState } from 'react'
import { PageLoader } from '@/components/ui/Spinner'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Funnel, MoreVertical } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useAuthStore } from '@/store/useAuthStore'
import { useCampaignLeadsPage, useMyLeadCampaigns, useSearchPipelines } from '@/api/queries'
import type { CampaignLeadListFilters, CampaignLeadScope } from '@/api/crmApi'
import { CampaignLeadFilterDialog } from './CampaignLeadFilterDialog'
import { NO_LEAD_FILTERS, UNASSIGNED, activeFilterCount, createdRangeFor, filtersFromParams, filtersToParams, type CampaignLeadFilters } from './campaignLeadFilters'
import { cn } from '@/lib/utils'
import { useHeaderTitle } from '@/store/usePageTitleStore'
import { LeadCard } from '@/features/contacts/LeadCard'
import { MoveLeadsBar } from './admin/MoveLeads'
import { PipelineLeadTools } from './admin/PipelineLeadTools'
import { PipelineOverview } from './reports/PipelineOverview'

export function CampaignLeadsPage() {
  // The address holds the pipeline's unguessable id; older links still carry its number.
  const { campaignId: urlId = '' } = useParams<{ campaignId: string }>()
  const { search: query, state } = useLocation()
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  // Admins see every lead in the pipeline (no staff filter) and can open any of them.
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { data: campaigns = [], isLoading: loadingCampaigns } = useMyLeadCampaigns()
  const campaign = campaigns.find((c) => c.id === urlId || c.ref === urlId)
  const campaignId = campaign?.id ?? (/^\d+$/.test(urlId) ? urlId : '')
  useEffect(() => {
    if (campaign?.ref && urlId !== campaign.ref) navigate(`/campaigns/${campaign.ref}/leads${query}`, { replace: true, state })
  }, [campaign, urlId, query, state, navigate])
  useHeaderTitle(campaign?.name ?? 'Pipeline')
  // The search lives in the URL (?q=) so an "Also found in" link can open another
  // pipeline with the same search already applied.
  const [searchParams, setSearchParams] = useSearchParams()
  const search = searchParams.get('q') ?? ''
  const setSearch = (q: string) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (q) next.set('q', q)
        else next.delete('q')
        return next
      },
      { replace: true },
    )
  // Filters also live in the URL, so Back from a lead keeps them.
  const filters = useMemo(() => filtersFromParams(searchParams), [searchParams])
  const filterCount = activeFilterCount(filters)
  const [filterOpen, setFilterOpen] = useState(false)
  const [toolsOpen, setToolsOpen] = useState(false)
  const applyFilters = (next: CampaignLeadFilters) => setSearchParams((prev) => filtersToParams(next, prev), { replace: true })
  const listFilters = useMemo<CampaignLeadListFilters>(
    () => ({
      stageId: filters.stageId || undefined,
      leadStatusId: filters.statusId || undefined,
      labelId: filters.labelId || undefined,
      groupId: filters.groupId || undefined,
      productId: filters.productId || undefined,
      flagId: filters.flagId || undefined,
      followup: filters.followup || undefined,
      meeting: filters.meeting || undefined,
      unassigned: (isAdmin && filters.staffId === UNASSIGNED) || undefined,
      ...createdRangeFor(filters),
    }),
    [filters, isAdmin],
  )
  // Admin's User filter: one staff member's leads (Unassigned is sent as its own flag).
  const adminStaffId = isAdmin && filters.staffId && filters.staffId !== UNASSIGNED ? filters.staffId : ''
  const { data: otherPipelines = [] } = useSearchPipelines(search, campaignId)
  // The list shows only the executive's own leads. A search looks across this
  // campaign (and only this campaign), so a lead owned by someone else shows up
  // locked with its owner's name.
  const scope: CampaignLeadScope = search ? 'campaign' : 'mine'
  const {
    items: leads,
    total,
    isLoading,
    error,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useCampaignLeadsPage({ campaignId, staffId: isAdmin ? adminStaffId : userId, anyStaff: isAdmin, scope, search, filters: listFilters })
  // Leads an admin ticked to move. Tied to the pipeline, so following "Also found in" starts with none.
  const [ticked, setTicked] = useState<{ pipelineId: string; ids: string[] }>({ pipelineId: campaignId, ids: [] })
  const selectedIds = ticked.pipelineId === campaignId ? ticked.ids : []
  const setSelectedIds = (ids: string[]) => setTicked({ pipelineId: campaignId, ids })

  if (!campaignId) {
    return loadingCampaigns ? <PageLoader fullPage /> : <p className="py-10 text-center text-[13px] text-[var(--text-muted)]">Pipeline not found.</p>
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&>form]:max-w-none [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or phone…" />
          </div>
          <button
            type="button"
            onClick={() => setFilterOpen(true)}
            aria-label={filterCount > 0 ? `Filters (${filterCount} on)` : 'Filters'}
            title="Filters"
            className={cn(
              'relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
              filterCount > 0 ? 'border-[var(--accent-border)] bg-[var(--accent-bg)]' : 'border-[var(--border)]',
            )}
          >
            <Funnel size={15} />
            {filterCount > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10px] font-semibold text-white">
                {filterCount}
              </span>
            )}
          </button>
          {isAdmin && (
            <button type="button" onClick={() => setToolsOpen(true)} aria-label="Pipeline actions" title="Pipeline actions" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)]">
              <MoreVertical size={17} />
            </button>
          )}
        </div>
        {isAdmin && (
          <PipelineOverview
            pipelineId={campaignId}
            selectedStaffId={filters.staffId}
            onPickStaff={(staffId) => applyFilters({ ...filters, staffId })}
            onPickNotStarted={(stageId) => applyFilters({ ...filters, stageId, statusId: '' })}
          />
        )}
        <CampaignLeadFilterDialog open={filterOpen} onClose={() => setFilterOpen(false)} value={filters} onApply={applyFilters} showStaff={isAdmin} />
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="min-w-0 text-[12.5px] font-semibold text-[var(--text-muted)]">
            {isLoading ? '' : search ? `${total} ${total === 1 ? 'result' : 'results'} for “${search}”` : `${total} ${total === 1 ? 'lead' : 'leads'}`}
          </p>
          {filterCount > 0 && (
            <button type="button" onClick={() => applyFilters(NO_LEAD_FILTERS)} className="shrink-0 text-[12.5px] font-semibold text-[var(--accent-strong)]">
              Clear filters
            </button>
          )}
        </div>
        {search && otherPipelines.length > 0 && (
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-lg border border-[var(--border)] bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">
            <span>Also found in:</span>
            {otherPipelines.map((p, i) => (
              <span key={p.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/campaigns/${p.id}/leads?q=${encodeURIComponent(search)}`)}
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  {p.name}
                </button>{' '}
                ({p.count}){i < otherPipelines.length - 1 ? ' ·' : ''}
              </span>
            ))}
          </p>
        )}
        {isLoading ? (
          <PageLoader />
        ) : error ? (
          <p className="py-8 text-center text-[13px] text-[var(--error)]">
            {error instanceof Error ? error.message : 'Failed to load leads'}
          </p>
        ) : leads.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
            {search
              ? `No results for “${search}”.`
              : filterCount > 0
                ? 'No leads match these filters.'
                : isAdmin
                ? 'No leads in this pipeline yet.'
                : 'No leads for you in this pipeline yet.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {leads.map((lead) => {
              // Another executive's lead: view-only, can't be called from here.
              const ownedByOther = Boolean(lead.assign_to_staff_id) && lead.assign_to_staff_id !== userId
              // Admins can still open and call it.
              const othersLead = !isAdmin && ownedByOther
              // from=list: the executive picked this lead, so saving the call brings
              // them back here (keeping the search) instead of moving to the next queue lead.
              const open = () => {
                // The whole list address (search + filters) rides along so Back / saving returns to the same list.
                const params = new URLSearchParams(searchParams)
                params.set('from', 'list')
                navigate(`/campaigns/${campaignId}/call/${lead.id}?${params}`)
              }
              const checked = selectedIds.includes(lead.id)
              return (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  onOpen={open}
                  locked={othersLead}
                  statusFallback="Fresh Inquiry"
                  hidePipelines
                  plain
                  selection={isAdmin ? { checked, onToggle: () => setSelectedIds(checked ? selectedIds.filter((x) => x !== lead.id) : [...selectedIds, lead.id]) } : undefined}
                />
              )
            })}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
        {toolsOpen && (
          <Dialog open variant="sheet" onClose={() => setToolsOpen(false)}>
            <Dialog.Header>
              <Dialog.Title>Pipeline actions</Dialog.Title>
              <Dialog.CloseButton onClose={() => setToolsOpen(false)} />
            </Dialog.Header>
            <Dialog.Body>
              <PipelineLeadTools pipelineId={campaignId} />
            </Dialog.Body>
          </Dialog>
        )}
        {isAdmin && <MoveLeadsBar pipelineId={campaignId} leadIds={selectedIds} onClear={() => setSelectedIds([])} onMoved={() => setSelectedIds([])} />}
      </div>
    </div>
  )
}
