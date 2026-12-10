import { Link } from 'react-router-dom'
import { ArrowRight, ChevronRight } from 'lucide-react'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { isOverdue } from './flagRequestText'
import { useFlagRequestsList } from './useFlagRequests'

const SHOWN = 3

/**
 * Home: the first few flags still waiting for an answer (staff: their own; admins and managers: everyone's), with
 * "View more" to the Contacts page's Flags tab. Hidden when nothing is waiting.
 */
export function HomeFlags() {
  const seesAll = useIsAdminOrManager()
  const { items, total } = useFlagRequestsList({ status: 'waiting' })
  if (items.length === 0) return null

  return (
    <section aria-labelledby="home-flags" className="flex flex-col gap-3">
      <h2 id="home-flags" className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">
        {seesAll ? 'Flags waiting' : 'Flagged for you'}
        <span className="rounded-full bg-[var(--warning)] px-1.5 text-[11px] leading-[18px] tracking-normal text-white tabular-nums">{total}</span>
      </h2>
      <div className="overflow-hidden rounded-2xl bg-[var(--surface)] shadow-[0_1px_2px_rgba(0,0,0,0.04)] ring-1 ring-[var(--border)]">
        <ul className="divide-y divide-[var(--border)]">
          {items.slice(0, SHOWN).map((request) => {
            const overdue = isOverdue(request)
            return (
              <li key={request.id}>
                <Link to={`/contacts/${request.lead_id}?tab=flags`} className="flex items-center gap-3 p-3.5 hover:bg-[var(--surface-hover)]">
                  <span className="h-10 w-1 shrink-0 rounded-full" style={{ background: request.flag_color }} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{request.contact_name ?? 'Unknown contact'}</span>
                      <span className="shrink-0 text-[11.5px] text-[var(--text-muted)]">{request.flag_name}</span>
                    </span>
                    <span className="mt-0.5 block truncate text-[12.5px] text-[var(--text)]">{request.message}</span>
                    <span className={cn('mt-0.5 block text-[11.5px]', overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]')}>
                      {overdue ? 'Overdue · ' : ''}
                      {seesAll ? `To ${request.assignee_name ?? 'Unassigned'}` : `From ${request.sent_by_name}`}
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-[var(--text-muted)]" />
                </Link>
              </li>
            )
          })}
        </ul>
        <Link
          to="/contacts?tab=flags"
          className="flex h-11 items-center justify-center gap-1.5 border-t border-[var(--border)] text-[13px] font-semibold text-[var(--accent-strong)] hover:bg-[var(--surface-hover)]"
        >
          View more <ArrowRight size={14} />
        </Link>
      </div>
    </section>
  )
}
