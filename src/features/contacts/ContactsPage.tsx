import { PageLoader } from '@/components/ui/Spinner'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CalendarClock, CheckSquare, Filter, X } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { SearchBox } from '@/components/ui/SearchBox'
import { SwipeRow } from '@/components/ui/SwipeRow'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useAuthStore } from '@/store/useAuthStore'
import { useContactGroups, useLeadsPage, useMyLeadCampaigns, useMyOpenFollowupsByContact } from '@/api/queries'
import { fetchLeadsPage, type CrmFollowup, type CrmLead } from '@/api/crmApi'
import { formatDate, formatTime } from '@/lib/followupFormat'
import { CampaignLeadFilterDialog } from '@/features/campaigns/CampaignLeadFilterDialog'
import { NO_LEAD_FILTERS, activeFilterCount, type CampaignLeadFilters } from '@/features/campaigns/campaignLeadFilters'
import { useLeadFilterChips } from './useLeadFilterChips'
import { CONTACT_TABS, contactsQuery, type ContactsTab } from './contactFilters'
import { useToast } from '@/components/ui/useToast'
import { LeadCard } from './LeadCard'
import { FlagViews } from '@/features/flagRequests/FlagViews'
import { useFlagRequestsList } from '@/features/flagRequests/useFlagRequests'
import { BulkActionBar } from './admin/BulkActions'
import { ImportExportButtons } from './admin/ImportExportButtons'

const MAX_BULK_SELECT = 500

const TAB_EMPTY: Record<ContactsTab, string> = {
  all: 'No contacts yet.',
  unassigned: 'No unassigned leads right now. New ones will show up here.',
  followup_today: 'No follow-ups due today.',
  overdue: 'Nothing overdue. 🎉',
  meeting_today: 'No meetings today.',
}

// The card's follow-up line: "Follow-up today 4:00 PM" or, once the day has passed, red "Overdue since 19/10/2026".
function followupLine(f: CrmFollowup): { text: string; overdue: boolean } {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
  const day = f.followup_date.slice(0, 10)
  if (day < today) return { text: `Overdue since ${formatDate(f.followup_date)}`, overdue: true }
  return { text: `Follow-up ${day === today ? 'today' : formatDate(f.followup_date)} · ${formatTime(f.followup_time)}`, overdue: false }
}

export function ContactsPage() {
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const [search, setSearch] = useState('')
  // Leads an admin has ticked for the bulk actions; kept while scrolling and across tabs/searches.
  const [selected, setSelected] = useState<Map<string, CrmLead>>(new Map())
  const [selectingAll, setSelectingAll] = useState(false)
  const { show } = useToast()
  // "Unassigned" = leads nobody has taken yet (e.g. new Facebook/WhatsApp leads); first to call or assign gets it.
  const [view, setView] = useState<ContactsTab>('all')
  // The Flags tab lists flags rather than contacts. Kept in the address, so Back from a contact returns to it.
  const [params, setParams] = useSearchParams()
  const showFlags = params.get('tab') === 'flags'
  const { total: waitingFlags } = useFlagRequestsList({ status: 'waiting' })
  // Staff with admin power see every contact in the business on every tab, not just their own.
  const isAdmin = useAuthStore((st) => st.isAdmin)
  // The same Filters popup as a pipeline's leads list, plus Pipeline.
  const [panel, setPanel] = useState<CampaignLeadFilters>(NO_LEAD_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const { staffId, allStaff, unassigned, filters } = contactsQuery(panel, view, userId, isAdmin)
  const filterCount = activeFilterCount(panel)
  // Every tab's total under the current search + filters: one tiny request each.
  const { data: counts } = useQuery({
    queryKey: ['my-leads', 'tab-counts', userId, isAdmin, search, panel],
    queryFn: async () => {
      const totals = await Promise.all(
        CONTACT_TABS.map(async (t) => (await fetchLeadsPage({ ...contactsQuery(panel, t.value, userId, isAdmin), page: 1, perPage: 1, search })).total),
      )
      return Object.fromEntries(CONTACT_TABS.map((t, i) => [t.value, totals[i]])) as Record<ContactsTab, number>
    },
    enabled: Boolean(userId),
  })
  const { data: openFollowups } = useMyOpenFollowupsByContact(userId)
  const {
    items: contacts,
    total: matchCount,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useLeadsPage({ staffId, search, unassigned, filters, allStaff })

  // Switching tabs returns to that tab's normal first page, not a leftover search.
  function switchView(next: ContactsTab) {
    setView(next)
    setSearch('')
    setParams({}, { replace: true })
  }

  const { data: pipelines = [] } = useMyLeadCampaigns()
  const chips = useLeadFilterChips(panel, pipelines)
  // For the admin bulk bar: the group being filtered by, if any.
  const { data: groups = [] } = useContactGroups()

  // Selects every contact on the current tab/search, not just the ones scrolled into view, up to the bulk-email cap.
  async function selectAll() {
    setSelectingAll(true)
    try {
      const all: CrmLead[] = []
      for (let page = 1; all.length < MAX_BULK_SELECT; page++) {
        const result = await fetchLeadsPage({ staffId, allStaff, page, search, unassigned, filters, perPage: 100 })
        all.push(...result.items)
        if (page >= result.totalPages) break
      }
      const picked = all.slice(0, MAX_BULK_SELECT)
      setSelected(new Map(picked.map((l) => [l.id, l])))
      if (all.length > MAX_BULK_SELECT) show({ title: `Selected the first ${MAX_BULK_SELECT} — that is the most at one time` })
    } catch (err) {
      show({ title: err instanceof Error ? err.message : 'Could not select all contacts', tone: 'error' })
    } finally {
      setSelectingAll(false)
    }
  }

  function toggleLead(lead: CrmLead) {
    setSelected((prev) => {
      const next = new Map(prev)
      if (next.has(lead.id)) next.delete(lead.id)
      else next.set(lead.id, lead)
      return next
    })
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Contacts" />
      <div className="mx-auto w-full max-w-5xl space-y-3 p-3 sm:p-4">
        {!showFlags && (
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
              <SearchBox value={search} onSubmit={setSearch} placeholder="Search by name or phone…" />
            </div>
            <button
              type="button"
              onClick={() => setFilterOpen(true)}
              aria-label={filterCount > 0 ? `Filter contacts, ${filterCount} on` : 'Filter contacts'}
              className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${filterCount > 0 ? 'bg-[var(--accent)] text-[var(--ink)]' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]'}`}
            >
              <Filter size={18} />
              {filterCount > 0 && (
                <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[var(--error)] px-1 text-center text-[11px] font-bold leading-5 text-white">{filterCount}</span>
              )}
            </button>
        </div>
        )}
        {/* One row; on a phone it swipes sideways — fade + arrows show there's more. */}
        <SwipeRow activeKey={showFlags ? 'flags' : view} ariaLabel="Contact views" className="flex w-fit max-w-full gap-2">
          {CONTACT_TABS.map(({ value: v, label }) => {
            const n = counts?.[v]
            // Unassigned and Overdue get a coloured count when there are any; the rest a plain one.
            const loud = n !== undefined && n > 0 && (v === 'unassigned' || v === 'overdue')
            return (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={!showFlags && view === v}
                onClick={() => switchView(v)}
                className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold ${
                  !showFlags && view === v ? 'bg-[var(--accent)] text-[var(--ink)]' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
                }`}
              >
                {label}
                {n !== undefined && (
                  <span
                    className={`rounded-full px-1.5 text-[10px] font-semibold tabular-nums ${
                      loud
                        ? v === 'overdue'
                          ? 'bg-[var(--error)] text-white'
                          : 'bg-[var(--warning)] text-white'
                        : !showFlags && view === v
                          ? 'bg-white/25 text-white'
                          : 'bg-[var(--surface-hover)] text-[var(--text-h)]'
                    }`}
                  >
                    {n}
                  </span>
                )}
              </button>
            )
          })}
          <button
            type="button"
            role="tab"
            aria-selected={showFlags}
            onClick={() => setParams({ tab: 'flags' }, { replace: true })}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold ${
              showFlags ? 'bg-[var(--accent)] text-[var(--ink)]' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]'
            }`}
          >
            Flags
            {waitingFlags > 0 && <span className="rounded-full bg-[var(--warning)] px-1.5 text-[10px] font-semibold tabular-nums text-white">{waitingFlags}</span>}
          </button>
        </SwipeRow>
        {showFlags ? (
          <FlagViews />
        ) : (
          <>
        <CampaignLeadFilterDialog
          open={filterOpen}
          onClose={() => setFilterOpen(false)}
          value={panel}
          onApply={setPanel}
          showStaff={isAdmin}
          pipelines={pipelines}
          applyLabel="Show contacts"
        />
        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <span
                key={c.key}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-bg)] py-1 pl-3 pr-1.5 text-[12px] font-medium text-[var(--accent-strong)]"
              >
                {c.label}
                <button type="button" aria-label={`Clear ${c.key} filter`} onClick={() => setPanel((p) => ({ ...p, ...c.clear }))} className="rounded-full p-0.5 hover:bg-[var(--surface-hover)]">
                  <X size={13} />
                </button>
              </span>
            ))}
            {chips.length > 1 && (
              <button type="button" onClick={() => setPanel(NO_LEAD_FILTERS)} className="px-1.5 text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-h)]">
                Clear all
              </button>
            )}
          </div>
        )}
        {search && !isLoading && (
          <p className="text-[12px] text-[var(--text-muted)]">
            {matchCount} {matchCount === 1 ? 'result' : 'results'} for “{search}”
          </p>
        )}

        {selected.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2">
            <span className="text-[12.5px] font-medium text-[var(--accent-strong)]">
              {selected.size} contact{selected.size === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => setSelected(new Map())}>
                Clear
              </Button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[13px] font-semibold text-[var(--text-h)]">
            {matchCount} {matchCount === 1 ? 'contact' : 'contacts'}
          </p>
          {isAdmin && contacts.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => void selectAll()} disabled={selectingAll}>
              <CheckSquare size={14} />
              {selectingAll ? 'Selecting…' : 'Select all'}
            </Button>
          )}
        </div>
        {isAdmin && <ImportExportButtons />}

        {isLoading ? (
          <PageLoader />
        ) : contacts.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
            {search ? `No results for “${search}”.` : chips.length > 0 ? 'No contacts match these filters.' : TAB_EMPTY[view]}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {contacts.map((lead) => (
              <LeadCard key={lead.id} lead={lead} onOpen={() => navigate(`/contacts/${lead.id}`)} selection={isAdmin ? { checked: selected.has(lead.id), onToggle: () => toggleLead(lead) } : undefined}>
                {(() => {
                  // Built from your own follow-ups, so it would be misleading on other staff's contacts: hidden for admins.
                  const fu = isAdmin ? undefined : openFollowups?.get(lead.contact_id)
                  if (!fu) return null
                  const line = followupLine(fu)
                  return (
                    <p className={`flex items-center gap-1.5 font-mono-num text-[12px] ${line.overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
                      <CalendarClock size={12} className="shrink-0" />
                      {line.text}
                    </p>
                  )
                })()}
              </LeadCard>
            ))}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
        {isAdmin && (
          <BulkActionBar leadIds={[...selected.keys()]} group={groups.find((g) => g.id === panel.groupId) ?? null} onDone={() => setSelected(new Map())} />
        )}
          </>
        )}
      </div>
    </div>
  )
}
