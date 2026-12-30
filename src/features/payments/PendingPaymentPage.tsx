import { useNavigate, useParams } from 'react-router-dom'
import { ChevronRight, IndianRupee, Plus, UserRound } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { useDeals, usePayments, usePendingSubscriptions } from '@/api/queries'
import { formatDate } from '@/lib/dateFormat'

const CARD = 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]'
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/** One thing still to be paid for (a deal or a subscription): how much is left, and what has come in so far. */
export function PendingPaymentPage() {
  // "deal-12" or "sub-4", as the Pending list names its rows.
  const { pendingKey = '' } = useParams()
  const [type, id] = pendingKey.split('-')
  const navigate = useNavigate()
  const { data: dealsData, isLoading: dealsLoading } = useDeals()
  const { data: subs = [], isLoading: subsLoading } = usePendingSubscriptions()
  const deal = type === 'deal' ? dealsData?.deals.find((d) => d.id === id) : undefined
  const sub = type === 'sub' ? subs.find((s) => s.id === id) : undefined
  const contactId = deal?.contact_id ?? sub?.contact_id
  const { data: paymentsData } = usePayments(contactId)

  if (dealsLoading || subsLoading) return <PageLoader />
  if (!contactId || (deal && (deal.status === 'canceled' || deal.balance_amount <= 0))) {
    return <p className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">Nothing is pending here any more. It may have been paid in full or cancelled.</p>
  }

  const client = deal?.contact_name ?? sub?.name ?? 'Unknown client'
  const label = deal ? deal.deal_name : `Subscription: ${sub?.product_name ?? 'Subscription'}`
  const total = deal?.deal_amount ?? sub?.amount ?? 0
  const received = deal?.net_paid_amount ?? sub?.paid_amount ?? 0
  const balance = deal?.balance_amount ?? sub?.balance ?? 0
  // A subscription is due by the time its term ends.
  const expected = deal ? (deal.expected_balance_date?.slice(0, 10) ?? null) : (sub?.end_date ?? null)
  const overdue = expected !== null && expected < new Date().toLocaleDateString('en-CA')
  const percent = total > 0 ? Math.max(0, Math.min(100, Math.round((received / total) * 100))) : 0
  const leadId = deal?.lead_id
  const payments = (paymentsData?.payments ?? [])
    .filter((p) => (deal ? p.deal_id === deal.id : p.subscription_id === sub?.id))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-2xl space-y-2.5 p-3 pb-6 sm:p-4">
        <section className={`${CARD} ${overdue ? '!border-[var(--error-border)]' : ''}`}>
          <p className="text-[12px] font-medium text-[var(--text-muted)]">Still to collect</p>
          <p className="font-mono-num mt-0.5 text-[28px] font-bold leading-none text-[var(--warning)]">{inr(balance)}</p>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${percent}%` }} />
          </div>
          <p className="mt-1.5 text-[12.5px] text-[var(--text-muted)]">
            Received {inr(received)} of {inr(total)} ({percent}%)
          </p>
          {expected && (
            <p className={`text-[12.5px] ${overdue ? 'font-semibold text-[var(--error)]' : 'text-[var(--text-muted)]'}`}>
              {deal ? 'Expected by' : 'Term ends'} {formatDate(expected, 'UTC')}
              {overdue && ' · overdue'}
            </p>
          )}
          {deal?.short_payment_reason && <p className="mt-2 rounded-lg bg-[var(--warning-bg)] px-2.5 py-1.5 text-[12.5px] text-[var(--warning)]">Reason: {deal.short_payment_reason}</p>}
          <button
            type="button"
            onClick={() => navigate('/payments/new', { state: { contactId, contactName: client, subscriptionId: sub?.id } })}
            className="mt-3 flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] text-[14px] font-semibold text-white hover:bg-[var(--accent-strong)]"
          >
            <Plus size={17} /> Log payment
          </button>
        </section>

        <section className={`${CARD} flex items-center gap-3`}>
          <Avatar name={client} size={40} />
          <p className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--text-h)]">{client}</p>
          {leadId && (
            <button
              type="button"
              onClick={() => navigate(`/contacts/${leadId}?tab=payment`)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]"
            >
              <UserRound size={15} /> Contact
            </button>
          )}
        </section>

        {deal ? (
          <button type="button" onClick={() => navigate(`/deals/${deal.id}`)} className={`${CARD} flex w-full items-center gap-2.5 text-left`}>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--text-h)]">{label}</span>
            <span className="text-[12px] font-semibold text-[var(--accent-strong)]">View deal</span>
            <ChevronRight size={16} className="shrink-0 text-[var(--text-muted)]" />
          </button>
        ) : (
          <p className={`${CARD} text-[13.5px] font-semibold text-[var(--text-h)]`}>{label}</p>
        )}

        {paymentsData && (
          <section className={CARD}>
            <h2 className="text-[13.5px] font-semibold text-[var(--text-h)]">Payments so far ({payments.length})</h2>
            {payments.length === 0 ? (
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">Nothing has been received yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {payments.map((p) => {
                  const refund = p.kind === 'refund'
                  return (
                    <li key={p.id}>
                      <button type="button" onClick={() => navigate(`/payments/${p.id}`)} className="flex w-full items-center gap-2.5 rounded-xl bg-[var(--bg)] px-2.5 py-2 text-left">
                        <IndianRupee size={16} className={`shrink-0 ${refund ? 'text-[var(--error)]' : 'text-[var(--success)]'}`} />
                        <span className="min-w-0 flex-1 truncate text-[12.5px] text-[var(--text-muted)]">
                          {refund ? 'Refund' : 'Payment'} · {p.mop} · {formatDate(p.payment_date ?? p.created_at, 'UTC')}
                          {p.status === 0 ? ' · voided' : ''}
                        </span>
                        <span className={`font-mono-num shrink-0 text-[13.5px] font-bold ${refund ? 'text-[var(--error)]' : 'text-[var(--text-h)]'} ${p.status === 0 ? 'line-through opacity-60' : ''}`}>
                          {refund ? '−' : ''}
                          {inr(p.amount)}
                        </span>
                        <ChevronRight size={15} className="shrink-0 text-[var(--text-muted)]" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
