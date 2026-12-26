import { useSearchParams } from 'react-router-dom'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import { cn } from '@/lib/utils'
import { FlaggedLeadList } from './FlaggedLeadList'
import { FlagRequestList } from './FlagRequestList'
import { useFlagRequestsList } from './useFlagRequests'

/**
 * Both kinds of flag, on the Flags page and the Contacts page's Flags tab: leads flagged after a call, and flags sent
 * to staff. Which one is open is kept in the address (?view=sent), so Back from a contact returns to it.
 */
export function FlagViews() {
  const seesAll = useIsAdminOrManager()
  const [params, setParams] = useSearchParams()
  const sent = params.get('view') === 'sent'
  const { total: waiting } = useFlagRequestsList({ status: 'waiting' })

  function show(next: boolean) {
    setParams(
      (current) => {
        const copy = new URLSearchParams(current)
        if (next) copy.set('view', 'sent')
        else copy.delete('view')
        return copy
      },
      { replace: true },
    )
  }

  return (
    <div className="space-y-3">
      <div role="tablist" aria-label="Kind of flag" className="grid grid-cols-2 border-b border-[var(--border)]">
        {[false, true].map((value) => (
          <button
            key={String(value)}
            type="button"
            role="tab"
            aria-selected={sent === value}
            onClick={() => show(value)}
            className={cn('-mb-px flex h-10 items-center justify-center gap-1.5 border-b-2 text-[13.5px] font-semibold', sent === value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
          >
            {value ? (seesAll ? 'Sent flags' : 'Sent to me') : 'Flagged leads'}
            {value && waiting > 0 && <span className="rounded-full bg-[var(--warning)] px-1.5 text-[11px] font-semibold tabular-nums text-white">{waiting}</span>}
          </button>
        ))}
      </div>
      {sent ? <FlagRequestList /> : <FlaggedLeadList />}
    </div>
  )
}
