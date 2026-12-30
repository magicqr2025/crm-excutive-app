import { PageLoader } from '@/components/ui/Spinner'
import { formatDate } from '@/lib/dateFormat'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Pencil, IndianRupee } from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card } from '@/components/ui/Card'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { useDealsPage } from '@/api/queries'
import type { CrmDeal, DealPaymentStatus } from '@/api/crmApi'
import { DealPaymentBadge } from '@/features/payments/DealPaymentSummary'
import { DealEditForm } from './DealEditForm'
import { STATUS_TONE, formatMoney } from './dealUi'

const PAYMENT_FILTER_LABEL: Record<DealPaymentStatus, string> = { partial: 'Partial', unpaid: 'Unpaid', paid: 'Paid' }

export function DealsPage() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState<DealPaymentStatus | undefined>(undefined)
  const { items: deals, total, summary, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = useDealsPage(search, paymentFilter)
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const [editingId, setEditingId] = useState<string | null>(null)

  function openDeal(deal: CrmDeal) {
    navigate(`/deals/${deal.id}`)
  }

  const totalAmount = summary?.total_amount ?? 0

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Deals" />
      <div className="space-y-2.5 p-3 sm:p-4">
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
            <IndianRupee size={19} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono-num truncate text-[20px] font-bold leading-tight text-[var(--text-h)]">₹{formatMoney(totalAmount)}</p>
            <p className="text-[12px] font-medium text-[var(--text-muted)]">
              {total} deal{total === 1 ? '' : 's'}
              {search ? ` for “${search}”` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/deals/new')}
            aria-label="Add deal"
            title="Add deal"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]"
          >
            <Plus size={19} />
          </button>
        </div>
        <div className="[&>form]:max-w-none">
          <SearchBox value={search} onSubmit={setSearch} placeholder="Search by deal or contact…" />
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Payment status">
          {([undefined, 'partial', 'unpaid', 'paid'] as const).map((value) => (
            <button
              key={value ?? 'all'}
              type="button"
              aria-pressed={paymentFilter === value}
              onClick={() => setPaymentFilter(value)}
              className={cn(
                'h-9 flex-1 rounded-full border text-[13px] font-semibold',
                paymentFilter === value ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
              )}
            >
              {value ? PAYMENT_FILTER_LABEL[value] : 'All'}
            </button>
          ))}
        </div>

        {isLoading ? (
          <PageLoader />
        ) : deals.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{search ? `No results for “${search}”.` : 'No deals yet.'}</p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3">
            {deals.map((deal) =>
              editingId === deal.id ? (
                <Card key={deal.id}>
                  <Card.Body className="!p-3">
                    <DealEditForm deal={deal} onDone={() => setEditingId(null)} onDeleted={() => setEditingId(null)} />
                  </Card.Body>
                </Card>
              ) : (
                <Card
                  key={deal.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDeal(deal)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') openDeal(deal)
                  }}
                  className="cursor-pointer hover:bg-[var(--surface-hover)]"
                >
                  <Card.Body className="!p-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={deal.contact_name ?? 'Unknown contact'} size={38} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold leading-tight text-[var(--text-h)]">{deal.deal_name}</p>
                        <p className="truncate text-[12px] text-[var(--text-muted)]">
                          {deal.contact_name ?? 'Unknown contact'}
                          {deal.product_name ? ` · ${deal.product_name}` : ''}
                        </p>
                      </div>
                      <p className="font-mono-num shrink-0 text-[16px] font-bold text-[var(--accent-strong)]">₹{formatMoney(deal.deal_amount)}</p>
                    </div>
                    {/* How much of it has come in. */}
                    {deal.status !== 'canceled' && (
                      <>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                          <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${deal.deal_amount > 0 ? Math.min(100, (deal.net_paid_amount / deal.deal_amount) * 100) : 0}%` }} />
                        </div>
                        <div className="mt-1 flex justify-between gap-2 text-[12px] text-[var(--text-muted)]">
                          <span>
                            Received <span className="font-mono-num font-semibold text-[var(--success)]">₹{formatMoney(deal.net_paid_amount)}</span>
                          </span>
                          {deal.balance_amount > 0 && (
                            <span>
                              Balance <span className="font-mono-num font-semibold text-[var(--warning)]">₹{formatMoney(deal.balance_amount)}</span>
                            </span>
                          )}
                        </div>
                        {deal.balance_amount > 0 && deal.short_payment_reason && (
                          <p className="truncate text-[12px] text-[var(--text-muted)]">
                            Reason: {deal.short_payment_reason}
                            {deal.expected_balance_date && ` · expected ${formatDate(deal.expected_balance_date, 'UTC')}`}
                          </p>
                        )}
                      </>
                    )}
                    {deal.deal_details && <p className="truncate text-[12px] text-[var(--text-muted)]">{deal.deal_details}</p>}
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <Badge tone={STATUS_TONE[deal.status]}>{deal.status}</Badge>
                      {deal.status !== 'canceled' && <DealPaymentBadge status={deal.payment_status} />}
                      {/* Only an admin or the deal's creator can change it (the server enforces this). */}
                      {(isAdmin || deal.offer_by_user_id === userId) && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            setEditingId(deal.id)
                          }}
                          aria-label="Edit deal"
                          title="Edit deal"
                          className="ml-auto flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                    </div>
                  </Card.Body>
                </Card>
              ),
            )}
          </div>
        )}
        <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
      </div>
    </div>
  )
}
