import { useEffect, useRef, useState } from 'react'
import { Check, CheckSquare, Filter, X } from 'lucide-react'
import { fetchLeadsPage, type CrmLead } from '@/api/crmApi'
import { useMyLeadCampaigns } from '@/api/queries'
import { Button } from '@/components/ui/Button'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { CampaignLeadFilterDialog } from '@/features/campaigns/CampaignLeadFilterDialog'
import { activeFilterCount, NO_LEAD_FILTERS, type CampaignLeadFilters } from '@/features/campaigns/campaignLeadFilters'
import { contactsQuery } from '@/features/contacts/contactFilters'
import { useLeadFilterChips } from '@/features/contacts/useLeadFilterChips'
import { errorText } from '@/features/team/teamUtils'
import { usePagedList } from '@/lib/usePagedList'
import { useAuthStore } from '@/store/useAuthStore'
import { usableEmail, type PickedLead } from './emailDraft'

/** The most the lead list gives in one request. */
const SELECT_ALL_PAGE = 500

const picked = (lead: CrmLead): PickedLead => ({ id: lead.id, name: lead.contact_name ?? 'Unnamed', email: lead.contact_email ?? '' })

interface ContactPickerProps {
  selected: Map<string, PickedLead>
  onChange: (update: (previous: Map<string, PickedLead>) => Map<string, PickedLead>) => void
}

/** Ticks contacts to email, using the same search and Filters popup as the Contacts page. */
export function ContactPicker({ selected, onChange }: ContactPickerProps) {
  const { show } = useToast()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const [search, setSearch] = useState('')
  const [panel, setPanel] = useState<CampaignLeadFilters>(NO_LEAD_FILTERS)
  const [filterOpen, setFilterOpen] = useState(false)
  const { data: pipelines = [] } = useMyLeadCampaigns()
  const chips = useLeadFilterChips(panel, pipelines)
  const filterCount = activeFilterCount(panel)
  // This page is for admins, who pick from everyone's contacts.
  const { staffId, allStaff, unassigned, filters } = contactsQuery(panel, 'all', userId, true)
  const list = usePagedList({
    queryKey: ['email-recipients', staffId, { search, unassigned, filters, allStaff }],
    fetchPage: (page) => fetchLeadsPage({ staffId, page, search, unassigned, filters, allStaff }),
    enabled: Boolean(userId),
  })

  const [selectingAll, setSelectingAll] = useState(false)
  // "Select all" reads many pages; its result is dropped if the search or filters changed meanwhile.
  const asked = JSON.stringify([search, panel])
  const latest = useRef(asked)
  useEffect(() => {
    latest.current = asked
  }, [asked])

  async function selectAll() {
    setSelectingAll(true)
    const askedFor = asked
    try {
      const found: CrmLead[] = []
      for (let page = 1; ; page++) {
        const result = await fetchLeadsPage({ staffId, allStaff, page, search, unassigned, filters, perPage: SELECT_ALL_PAGE })
        found.push(...result.items)
        if (page >= result.totalPages) break
        if (latest.current !== askedFor) return
      }
      if (latest.current !== askedFor) return
      const withEmail = found.filter((l) => usableEmail(l.contact_email))
      onChange((previous) => {
        const next = new Map(previous)
        for (const lead of withEmail) next.set(lead.id, picked(lead))
        return next
      })
      const without = found.length - withEmail.length
      show({
        title: `Selected ${withEmail.length.toLocaleString()} contact${withEmail.length === 1 ? '' : 's'} with an email${without ? `. ${without.toLocaleString()} without one left out.` : ''}`,
        tone: 'success',
      })
    } catch (e) {
      show({ title: `Couldn't select them all, so none were added: ${errorText(e)}`, tone: 'error' })
    } finally {
      setSelectingAll(false)
    }
  }

  function toggle(lead: CrmLead) {
    onChange((previous) => {
      const next = new Map(previous)
      if (!next.delete(lead.id)) next.set(lead.id, picked(lead))
      return next
    })
  }

  const narrowed = Boolean(search) || filterCount > 0

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Name, phone or email…" />
        </div>
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-label={`Filter${filterCount > 0 ? ` (${filterCount} on)` : ''}`}
          className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${filterCount > 0 ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'border-[var(--border)] text-[var(--text-h)]'}`}
        >
          <Filter size={16} />
          {filterCount > 0 && <span className="absolute -right-1 -top-1 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[10.5px] font-bold text-white">{filterCount}</span>}
        </button>
      </div>
      <CampaignLeadFilterDialog open={filterOpen} onClose={() => setFilterOpen(false)} value={panel} onApply={setPanel} showStaff pipelines={pipelines} applyLabel="Show contacts" />
      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {chips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-bg)] py-1 pl-3 pr-1.5 text-[12px] font-medium text-[var(--accent-strong)]">
              {c.label}
              <button type="button" aria-label={`Clear ${c.key} filter`} onClick={() => setPanel((p) => ({ ...p, ...c.clear }))} className="rounded-full p-0.5 hover:bg-[var(--surface-hover)]">
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--accent-bg)] px-3 py-2">
        <span className="text-[13px] font-semibold text-[var(--text-h)]">{selected.size.toLocaleString()} selected</span>
        <span className="flex items-center gap-2">
          {selected.size > 0 && (
            <Button type="button" size="sm" variant="secondary" onClick={() => onChange(() => new Map())}>
              Clear
            </Button>
          )}
          <Button type="button" size="sm" variant="outline" onClick={() => void selectAll()} disabled={selectingAll || list.total === 0}>
            <CheckSquare size={14} /> {selectingAll ? 'Selecting…' : `Select all${narrowed ? ' matching' : ''} (${list.total.toLocaleString()})`}
          </Button>
        </span>
      </div>
      <p className="text-[12px] text-[var(--text-muted)]">Ticks stay when you search or filter. Contacts without a usable email can't be ticked.</p>

      {list.isLoading ? (
        <PageLoader />
      ) : list.isError && list.items.length === 0 ? (
        <p role="alert" className="py-6 text-center text-[13px] text-[var(--error)]">
          {errorText(list.error)}
        </p>
      ) : list.items.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-6 text-center text-[13px] text-[var(--text-muted)]">{narrowed ? 'No contacts match.' : 'No contacts yet.'}</p>
      ) : (
        <div className="max-h-[420px] overflow-y-auto">
          <ul className="space-y-1.5">
            {list.items.map((lead) => {
              const usable = usableEmail(lead.contact_email)
              const ticked = selected.has(lead.id)
              return (
                <li key={lead.id}>
                  <label
                    className={`flex min-h-14 items-center gap-3 rounded-2xl border px-3 py-2 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[var(--accent)] ${usable ? 'cursor-pointer' : 'cursor-not-allowed opacity-55'} ${ticked ? 'border-[var(--accent-border)] bg-[var(--accent-bg)]' : 'border-[var(--border)]'}`}
                  >
                    <input type="checkbox" checked={ticked} disabled={!usable} onChange={() => toggle(lead)} className="sr-only" />
                    <span aria-hidden className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[13.5px] font-bold ${ticked ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]'}`}>
                      {ticked ? <Check size={17} /> : (lead.contact_name ?? 'U').charAt(0).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-medium text-[var(--text-h)]">{lead.contact_name ?? 'Unnamed'}</span>
                      <span className="block truncate text-[12px] text-[var(--text-muted)]">
                        {usable ? lead.contact_email : lead.contact_email ? `${lead.contact_email} — not a usable address` : 'No email'}
                      </span>
                    </span>
                  </label>
                </li>
              )
            })}
          </ul>
          <InfiniteScrollFooter hasNextPage={list.hasNextPage} isFetchingNextPage={list.isFetchingNextPage} onLoadMore={() => void list.fetchNextPage()} />
        </div>
      )}
    </div>
  )
}
