import { PageLoader } from '@/components/ui/Spinner'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Link2, Plus, SlidersHorizontal } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { useMeetingsPage } from '@/api/queries'
import { useAuthStore } from '@/store/useAuthStore'
import type { MeetingView } from '@/api/crmApi'
import { MeetingCard } from './MeetingCard'
import { MeetingStatCards, MEETING_VIEW_LABEL } from './MeetingStatCards'
import { UnclaimedBookingsPanel } from './UnclaimedBookingsPanel'
import { DEFAULT_MEETING_RANGE, allCardFor, describeRange, rangeBounds, type MeetingRangeValue } from './meetingRange'
import { MeetingRangeBar } from './MeetingRangeBar'

type SourceFilter = '' | 'booking' | 'manual'

export function MeetingsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  // Which stat card is selected ('all' = no card filter), the page-wide date range and the source filter.
  const [view, setView] = useState<MeetingView>('all')
  // Default: meetings happening today, whenever they were created.
  const [range, setRange] = useState<MeetingRangeValue>(DEFAULT_MEETING_RANGE)
  const [source, setSource] = useState<SourceFilter>('')

  // "Now" splits Upcoming from Overdue; refreshed each minute so a meeting moves across while the page is open.
  const [nowIso, setNowIso] = useState(() => new Date().toISOString())
  useEffect(() => {
    const t = setInterval(() => setNowIso(new Date().toISOString()), 60_000)
    return () => clearInterval(t)
  }, [])
  // Local-day bounds: the same instants on every render within a day, so the query key stays stable.
  const bounds = rangeBounds(range)

  const {
    items: meetings,
    total,
    summary: counts,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useMeetingsPage({
    search: search || undefined,
    view,
    upcomingFrom: nowIso,
    source: source || undefined,
    ...(range.basis === 'meeting' ? { dateFrom: bounds.from, dateTo: bounds.to } : { createdFrom: bounds.from, createdTo: bounds.to }),
  })
  const allCard = allCardFor(range)
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const filtered = Boolean(search || source)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const tool = 'relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border'
  const plain = 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]'

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Meetings" />
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1 [&>form]:max-w-none">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search meetings…" />
          </div>
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            aria-label="Filters"
            title="Filters"
            className={`${tool} ${filtersOpen || source || range.basis !== 'meeting' ? 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : plain}`}
          >
            <SlidersHorizontal size={16} />
          </button>
          <button type="button" onClick={() => navigate('/meetings/links')} aria-label="Booking links" title="Booking links" className={`${tool} ${plain}`}>
            <Link2 size={16} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/meetings/new')}
            aria-label="Schedule a meeting"
            title="Schedule a meeting"
            className={`${tool} border-[var(--accent)] bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]`}
          >
            <Plus size={18} />
          </button>
        </div>
        <UnclaimedBookingsPanel />
        <MeetingStatCards view={view} counts={counts} onSelect={setView} allCard={allCard} />
        <MeetingRangeBar value={range} onChange={setRange} showBasis={filtersOpen} />
        {filtersOpen && (
          <select
            aria-label="Source"
            value={source}
            onChange={(e) => setSource(e.target.value as SourceFilter)}
            className="h-10 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 text-[13px] text-[var(--text-h)]"
          >
            <option value="">All sources</option>
            <option value="booking">Booked online</option>
            <option value="manual">Added manually</option>
          </select>
        )}
        {!isLoading && (
          <p className="text-[12px] font-medium text-[var(--text-muted)]">
            {search ? `${total} ${total === 1 ? 'result' : 'results'} for “${search}”` : describeRange(range)}
          </p>
        )}

        {isLoading ? (
          <PageLoader />
        ) : meetings.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
            {filtered ? 'No meetings match your search or filters.' : `No ${view === 'all' ? '' : `${MEETING_VIEW_LABEL[view].toLowerCase()} `}meetings in this range. Try a wider range.`}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {meetings.map((meeting) => (
              <MeetingCard key={meeting.id} meeting={meeting} userId={userId} isAdmin={isAdmin} showContact onOpen={() => navigate(`/meetings/${meeting.id}`)} />
            ))}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
    </div>
  )
}
