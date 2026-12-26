import { useState } from 'react'
import { Check, Clock, Flag, PhoneOff } from 'lucide-react'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import type { FlagRequestStatus } from '@/api/flagRequestsApi'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { FlagRequestCard } from './FlagRequestCard'
import { STATUS_LABEL } from './flagRequestText'
import { useFlagRequestsList } from './useFlagRequests'

const FILTERS: { value: FlagRequestStatus | undefined; icon: typeof Flag; color: string }[] = [
  { value: 'waiting', icon: Clock, color: 'var(--warning)' },
  { value: 'not_talked', icon: PhoneOff, color: 'var(--error)' },
  { value: 'talked', icon: Check, color: 'var(--success)' },
  { value: undefined, icon: Flag, color: 'var(--accent)' },
]

/**
 * Flags sent to staff and their answers. Admins and managers see
 * all; staff see the ones on their own leads.
 */
export function FlagRequestList() {
  const seesAll = useIsAdminOrManager()
  // Staff open on what still needs an answer; admins and managers on everything.
  const defaultStatus: FlagRequestStatus | undefined = seesAll ? undefined : 'waiting'
  const [status, setStatus] = useState<FlagRequestStatus | undefined>(defaultStatus)
  const [search, setSearch] = useState('')
  const { items, summary, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } = useFlagRequestsList({ status, search: search || undefined })

  // A search shows every flag of that contact, answered ones too; clearing it goes back to the usual view.
  function runSearch(next: string) {
    if (next === search) return
    setSearch(next)
    setStatus(next ? undefined : defaultStatus)
  }

  return (
    <div className="space-y-3">
        <div role="tablist" aria-label="Filter by status" className="grid grid-cols-4 gap-2">
          {FILTERS.map(({ value, icon: Icon, color }) => {
            const on = status === value
            const count = summary && (value ? summary[value] : summary.waiting + summary.not_talked + summary.talked)
            return (
              <button
                key={value ?? 'all'}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setStatus(value)}
                className={cn(
                  'flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border px-1 py-2',
                  on ? 'border-[var(--accent)] bg-[var(--accent-bg)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)] bg-[var(--surface)]',
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Icon size={15} aria-hidden style={{ color }} />
                  <span className="font-mono-num text-[17px] font-semibold text-[var(--text-h)]">{count ?? '–'}</span>
                </span>
                <span className="whitespace-nowrap text-[11.5px] font-semibold text-[var(--text-h)]">{value ? STATUS_LABEL[value] : 'All'}</span>
              </button>
            )
          })}
        </div>
        <div className="[&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
          <SearchBox value={search} onSubmit={runSearch} placeholder="Search name, number or email" />
        </div>

        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Could not load the flags. Check your connection and try again.</p>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center text-[13px] text-[var(--text-muted)]">
            <Flag size={28} aria-hidden />
            {search
              ? `No flag matches “${search}”.`
              : status === 'waiting'
                ? 'Nothing waiting for an answer.'
                : seesAll
                  ? 'No flags here. Open a contact and tap “Send flag”.'
                  : 'No flags here.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-2.5 md:grid-cols-2">
            {items.map((request) => (
              <FlagRequestCard key={request.id} request={request} />
            ))}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
    </div>
  )
}
