import { useState } from 'react'
import { Filter, Repeat } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { PageHeader } from '@/components/layout/PageHeader'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { PageLoader } from '@/components/ui/Spinner'
import { useCancelSubscription, useSubscriptionsPage } from '@/api/queries'
import { useToast } from '@/components/ui/useToast'
import { useAuthStore } from '@/store/useAuthStore'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { EditSubscriptionDialog } from './admin/EditSubscriptionDialog'
import { SalespersonFilter } from './admin/SalespersonFilter'
import type { CrmSubscription, SubscriptionStatusFilter } from '@/api/crmApi'
import { SubscriptionCard } from './SubscriptionCard'
import { RenewDialog } from './RenewDialog'
import { LostDialog } from './LostDialog'
import { PaymentDialog } from './PaymentDialog'

const FILTERS: { value: SubscriptionStatusFilter | 'all'; label: string }[] = [
  { value: 'expiring', label: 'Expiring' },
  { value: 'active', label: 'Active' },
  { value: 'expired', label: 'Expired' },
  { value: 'lost', label: 'Lost' },
  { value: 'all', label: 'All' },
]

// The signed-in executive's subscriptions (the server only returns the ones
// they sell or created; an admin gets everyone's), soonest-ending first, so the ones that need a renewal
// call lead the list. Server-paged with infinite scroll like the other lists.
export function SubscriptionsPage() {
  const [filter, setFilter] = useState<SubscriptionStatusFilter | 'all'>('expiring')
  const [search, setSearch] = useState('')
  const [renewing, setRenewing] = useState<CrmSubscription | null>(null)
  const [losing, setLosing] = useState<CrmSubscription | null>(null)
  const [paying, setPaying] = useState<CrmSubscription | null>(null)
  const [salespersonId, setSalespersonId] = useState('')
  const [showFilter, setShowFilter] = useState(false)
  const [editing, setEditing] = useState<CrmSubscription | null>(null)
  const [cancelling, setCancelling] = useState<CrmSubscription | null>(null)
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const cancel = useCancelSubscription()
  const { show } = useToast()
  const queryClient = useQueryClient()
  const { items, total, isLoading, isError, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useSubscriptionsPage({ search, status: filter === 'all' ? undefined : filter, salespersonId: salespersonId || undefined })

  function confirmCancel() {
    if (!cancelling) return
    cancel.mutate(cancelling.id, {
      onSuccess: () => {
        show({ title: 'Subscription cancelled', tone: 'success' })
        setCancelling(null)
      },
      onError: (err) => {
        show({ title: errorText(err), tone: 'error' })
        setCancelling(null)
      },
    })
  }

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title="Subscriptions" />
      <div className="mx-auto w-full max-w-6xl space-y-3 px-3 pt-3 sm:px-4">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1 [&_form]:max-w-none [&_input]:h-11 [&_input]:rounded-full">
            <SearchBox value={search} onSubmit={setSearch} placeholder="Search customer or product…" />
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowFilter((v) => !v)}
              aria-expanded={showFilter}
              aria-label={salespersonId ? 'Salesperson filter, on' : 'Salesperson filter'}
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${showFilter || salespersonId ? 'bg-[var(--accent)] text-white' : 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]'}`}
            >
              <Filter size={18} />
            </button>
          )}
        </div>
        {isAdmin && showFilter && <SalespersonFilter value={salespersonId} onChange={setSalespersonId} />}
        <div role="tablist" aria-label="Subscription status" className="grid grid-cols-5 border-b border-[var(--border)]">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => setFilter(f.value)}
              className={`-mb-px h-10 whitespace-nowrap border-b-2 text-[13px] font-semibold ${filter === f.value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {!isLoading && !isError && (
          <p className="text-[12.5px] font-medium text-[var(--text-muted)]">
            {total} subscription{total === 1 ? '' : 's'}
          </p>
        )}
      </div>
      <div className="mx-auto w-full max-w-6xl px-3 pb-4 pt-2 sm:px-4">
        {isLoading ? (
          <PageLoader />
        ) : isError ? (
          <div className="py-8 text-center text-[13px] text-[var(--error)]">
            <p>{error instanceof Error ? error.message : 'Could not load subscriptions.'}</p>
            <button onClick={() => void queryClient.invalidateQueries({ queryKey: ['subscriptions'] })} className="mt-2 underline">
              Try again
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-[13px] text-[var(--text-muted)]">
            <Repeat size={28} aria-hidden />
            No subscriptions here.
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((sub) => (
              <SubscriptionCard
                key={sub.id}
                subscription={sub}
                onRenew={setRenewing}
                onLost={setLosing}
                onPayment={setPaying}
                onEdit={isAdmin ? setEditing : undefined}
                onCancel={isAdmin ? setCancelling : undefined}
              />
            ))}
          </div>
        )}
        <InfiniteScrollFooter
          hasNextPage={Boolean(hasNextPage)}
          isFetchingNextPage={isFetchingNextPage}
          onLoadMore={() => void fetchNextPage()}
        />
      </div>
      <RenewDialog subscription={renewing} onClose={() => setRenewing(null)} />
      <LostDialog subscription={losing} onClose={() => setLosing(null)} />
      <PaymentDialog subscription={paying} onClose={() => setPaying(null)} />
      {isAdmin && editing && <EditSubscriptionDialog key={editing.id} subscription={editing} onClose={() => setEditing(null)} />}
      {isAdmin && cancelling && (
        <ConfirmDialog title="Cancel this subscription?" confirmLabel="Cancel subscription" busy={cancel.isPending} onConfirm={confirmCancel} onClose={() => setCancelling(null)}>
          <p>
            {cancelling.name ?? 'This customer'}
            {cancelling.product_name ? ` · ${cancelling.product_name}` : ''}. Renewal reminders stop. This can't be undone.
          </p>
          {cancelling.paid_amount > 0 && <p className="mt-2 text-[var(--text-muted)]">Money already received stays recorded. Cancelling doesn't refund it.</p>}
        </ConfirmDialog>
      )}
    </div>
  )
}
