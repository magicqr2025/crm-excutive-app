import { useState } from 'react'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { SearchBox } from '@/components/ui/SearchBox'
import { PageLoader } from '@/components/ui/Spinner'
import { SwipeRow } from '@/components/ui/SwipeRow'
import type { FlagRequestStatus } from '@/api/flagRequestsApi'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { FlagRequestCard } from './FlagRequestCard'
import { STATUS_LABEL } from './flagRequestText'
import { useFlagRequestsList } from './useFlagRequests'

const STATUSES: FlagRequestStatus[] = ['waiting', 'not_talked', 'talked']

/**
 * The Contacts page's Flags tab: search, status filter and the flags themselves. Admins and managers see all;
 * staff see the ones on their own leads.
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
      <SearchBox value={search} onSubmit={runSearch} placeholder="Search name, number or email" />
      <SwipeRow activeKey={status ?? 'all'} ariaLabel="Filter by status" className="flex w-fit max-w-full gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
        {[undefined, ...STATUSES].map((s) => (
          <button
            key={s ?? 'all'}
            type="button"
            role="tab"
            aria-selected={status === s}
            onClick={() => setStatus(s)}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[12.5px] font-medium',
              status === s ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-muted)]',
            )}
          >
            {s ? STATUS_LABEL[s] : 'All'}
            {s && summary && (
              <span className={cn('rounded-full px-1.5 text-[11px] font-semibold tabular-nums', status === s ? 'bg-white/25' : 'bg-[var(--surface-hover)] text-[var(--text-h)]')}>
                {summary[s]}
              </span>
            )}
          </button>
        ))}
      </SwipeRow>

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Could not load the flags. Check your connection and try again.</p>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">
          {search
            ? `No flag matches “${search}”.`
            : status === 'waiting'
              ? 'Nothing waiting for an answer.'
              : seesAll
                ? 'No flags here. Open a contact and tap “Send flag”.'
                : 'No flags here.'}
        </p>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
          {items.map((request) => (
            <FlagRequestCard key={request.id} request={request} />
          ))}
        </div>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
    </div>
  )
}
