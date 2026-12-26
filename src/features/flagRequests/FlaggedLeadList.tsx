import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { openCard } from './openCard'
import { Check, Clock, Filter, Flag, MoreVertical, Phone, Plus, Settings2, User, X } from 'lucide-react'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { LeadWhatsAppButtons } from '@/components/LeadWhatsAppButtons'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { Dialog } from '@/components/ui/Dialog'
import { fetchFlaggedLeadsPage } from '@/api/crmApi'
import { FlagDialog } from '@/features/leadSetup/FlagsPage'
import { useLeadFlags } from '@/api/queries'
import { useAuthStore } from '@/store/useAuthStore'
import { formatDateTime } from '@/lib/dateFormat'
import { usePagedList } from '@/lib/usePagedList'
import { cn } from '@/lib/utils'

/** Leads carrying a call flag (raised from the after-call popup). Admins see all; staff see their own leads. */
export function FlaggedLeadList() {
  const navigate = useNavigate()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const businessId = useAuthStore((s) => s.activeBusinessId)
  const [search, setSearch] = useState('')
  const [flagId, setFlagId] = useState('')
  const [adding, setAdding] = useState(false)
  const [filtering, setFiltering] = useState(false)
  const [menu, setMenu] = useState(false)
  const { data: flags = [] } = useLeadFlags()
  // A turned-off flag keeps its button only while some lead still has it.
  const shownFlags = flags.filter((f) => f.active || (f.lead_count ?? 0) > 0)
  const picked = flags.find((f) => f.id === flagId)
  const { items, total, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } = usePagedList({
    // Under "my-leads", so saving a call or editing a lead refreshes this list too.
    queryKey: ['my-leads', 'flagged', businessId, flagId, search],
    fetchPage: (page) => fetchFlaggedLeadsPage({ page, flagId, search }),
    enabled: Boolean(businessId),
  })

  return (
    <div className="space-y-3">
      {/* One row: search, the flag filter, and (admins) a menu for the flag tools. */}
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search name or phone…" />
        </div>
        <button
          type="button"
          onClick={() => setFiltering(true)}
          aria-label={picked ? `Filter by flag, showing ${picked.name}` : 'Filter by flag'}
          className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', picked ? 'bg-[var(--accent)] text-white' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]')}
        >
          <Filter size={18} />
        </button>
        {isAdmin && (
          <div className="relative shrink-0">
            <button type="button" aria-label="Flag options" aria-expanded={menu} onClick={() => setMenu((v) => !v)} className="flex h-11 w-9 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
              <MoreVertical size={20} />
            </button>
            {menu && (
              <>
                <button type="button" aria-label="Close menu" onClick={() => setMenu(false)} className="fixed inset-0 z-20 cursor-default" />
                <div className="absolute right-0 top-12 z-30 w-44 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setMenu(false)
                      setAdding(true)
                    }}
                    className="flex h-11 w-full items-center gap-2.5 px-3.5 text-[13.5px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
                  >
                    <Plus size={16} /> Add flag
                  </button>
                  <Link to="/admin/flags" state={{ stepBack: true }} className="flex h-11 items-center gap-2.5 px-3.5 text-[13.5px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                    <Settings2 size={16} /> Manage flags
                  </Link>
                </div>
              </>
            )}
          </div>
        )}
      </div>
      {adding && <FlagDialog flag={null} onClose={() => setAdding(false)} />}
      {filtering && (
        <Dialog open onClose={() => setFiltering(false)} variant="sheet" className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>Show which flag?</Dialog.Title>
            <Dialog.CloseButton onClose={() => setFiltering(false)} />
          </Dialog.Header>
          <Dialog.Body className="px-2 py-2">
            {[{ id: '', name: 'All flags', color: '', active: true }, ...shownFlags].map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                aria-pressed={flagId === f.id}
                onClick={() => {
                  setFlagId(f.id)
                  setFiltering(false)
                }}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 text-left text-[14px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
              >
                <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ background: f.color || 'var(--accent)' }} />
                <span className="min-w-0 flex-1 truncate">
                  {f.name}
                  {!f.active && <span className="text-[11.5px] text-[var(--text-muted)]"> (off)</span>}
                </span>
                {flagId === f.id && <Check size={17} className="shrink-0 text-[var(--accent-strong)]" />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}

      <div className="flex min-h-7 items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium text-[var(--text-muted)]">
          {total} flagged {total === 1 ? 'lead' : 'leads'}
        </p>
        {picked && (
          <button type="button" onClick={() => setFlagId('')} aria-label="Show all flags" className="flex h-7 min-w-0 items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] pl-2.5 pr-2 text-[12px] font-semibold text-[var(--text-h)]">
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: picked.color }} />
            <span className="truncate">{picked.name}</span>
            <X size={13} className="shrink-0" />
          </button>
        )}
      </div>

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Could not load the flagged leads. Check your connection and try again.</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
          <Flag size={28} aria-hidden />
          {search || flagId ? 'No flagged lead matches.' : 'No flagged leads. Flags picked after a call show up here.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-2.5 md:grid-cols-2">
          {items.map((lead) => {
            const flag = flags.find((f) => f.id === lead.flag_id)
            return (
              <article
                key={lead.id}
                onClick={(e) => openCard(e, () => navigate(`/contacts/${lead.id}`))}
                className="cursor-pointer space-y-2 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] hover:bg-[var(--surface-hover)]"
              >
                <Link to={`/contacts/${lead.id}`} className="block space-y-2">
                  <span className="flex items-center gap-2.5">
                    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: flag?.color ?? 'var(--text-muted)' }}>
                      <Flag size={17} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold text-[var(--text-h)]">{lead.contact_name ?? 'Unknown contact'}</span>
                      <span className="flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
                        <Phone size={11} aria-hidden /> {lead.contact_phone ?? '—'}
                      </span>
                    </span>
                    {flag && <span className="max-w-[40%] shrink-0 truncate rounded-full border border-[var(--border)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-h)]">{flag.name}</span>}
                  </span>
                  {lead.flag_note && <span className="block break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[13.5px] text-[var(--text-h)]">{lead.flag_note}</span>}
                </Link>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5 text-[12px] text-[var(--text-muted)]">
                    <p className="flex items-center gap-1">
                      <User size={12} aria-hidden className="shrink-0" />
                      <span className="truncate">{lead.assign_staff_name ?? 'Unassigned'}</span>
                    </p>
                    {lead.flag_note_updated_at && (
                      <p className="flex items-center gap-1">
                        <Clock size={12} aria-hidden className="shrink-0" /> {formatDateTime(lead.flag_note_updated_at)}
                      </p>
                    )}
                  </div>
                  <LeadWhatsAppButtons size="sm" contactId={lead.contact_id} phone={lead.contact_phone} countryCode={lead.contact_country_code} ownerStaffId={lead.assign_to_staff_id} />
                </div>
              </article>
            )
          })}
        </div>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
    </div>
  )
}
