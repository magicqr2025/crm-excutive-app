import { Flag } from 'lucide-react'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { useLeadFlags } from '@/api/queries'
import type { CrmLead } from '@/api/crmApi'
import { FlagRequestCard } from './FlagRequestCard'
import { useFlagRequestsList } from './useFlagRequests'

/** A contact's "Flags" tab: the flag on the lead now, then every flag sent for this client and its answer. */
export function LeadFlagsTab({ lead }: { lead: CrmLead }) {
  const { data: flags = [] } = useLeadFlags()
  const { items, isLoading, isError, hasNextPage, isFetchingNextPage, fetchNextPage } = useFlagRequestsList({ leadId: lead.id })
  const flag = flags.find((f) => f.id === lead.flag_id)

  return (
    <div className="space-y-3">
      {flag && (
        <div className="flex items-start gap-3 rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: flag.color }} />
          <p className="min-w-0 break-words text-[13px] text-[var(--text)]">
            <span className="text-[var(--text-muted)]">Flag on this contact now: </span>
            <span className="font-semibold text-[var(--text-h)]">{flag.name}</span>
            {lead.flag_note && <span className="block text-[var(--text-muted)]">{lead.flag_note}</span>}
          </p>
        </div>
      )}

      {isLoading ? (
        <PageLoader />
      ) : isError ? (
        <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Could not load the flags. Check your connection and try again.</p>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Flag size={20} className="text-[var(--text-muted)]" />
          <p className="text-[13px] text-[var(--text-muted)]">No flags have been sent for this contact.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
          {items.map((request) => (
            <FlagRequestCard key={request.id} request={request} onLeadPage />
          ))}
        </div>
      )}
      <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
    </div>
  )
}
