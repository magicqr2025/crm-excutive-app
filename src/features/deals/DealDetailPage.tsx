import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarPlus, Clock, IndianRupee, Package, Pencil, RotateCcw, User, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import { useDeals, usePayments, useStaffList } from '@/api/queries'
import { DealPaymentBadge } from '@/features/payments/DealPaymentSummary'
import { staffName } from '@/features/meetings/meetingUi'
import { formatDate } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { DealEditForm } from './DealEditForm'
import { STATUS_TONE, formatMoney } from './dealUi'

const CARD = 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]'

function Fact({ icon: Icon, color, label, children }: { icon: LucideIcon; color: string; label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-sm)]">
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-[10.5px] leading-tight text-[var(--text-muted)]">{label}</dt>
        <dd className="break-words text-[12.5px] font-semibold leading-tight text-[var(--text-h)]">{children}</dd>
      </div>
    </div>
  )
}

/** Everything about one deal: how much is in, who it belongs to and each payment against it. */
export function DealDetailPage() {
  const { dealId = '' } = useParams()
  const navigate = useNavigate()
  // There is no single-deal request, so it is picked from the deals this person may see.
  const { data, isLoading, error } = useDeals()
  const deal = data?.deals.find((d) => d.id === dealId)
  const { data: paymentsData } = usePayments(deal?.contact_id)
  const { data: staff = [] } = useStaffList()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [editing, setEditing] = useState(false)

  if (isLoading) return <PageLoader />
  if (!deal) {
    return (
      <p className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">
        {error instanceof Error ? error.message : 'Could not open this deal. It may not exist, or you may not have access to it.'}
      </p>
    )
  }

  const name = deal.contact_name ?? 'Unknown contact'
  const live = deal.status !== 'canceled'
  const percent = deal.deal_amount > 0 ? Math.min(100, Math.round((deal.net_paid_amount / deal.deal_amount) * 100)) : 0
  // Only an admin or the deal's creator can change it (the server enforces this).
  const canEdit = isAdmin || deal.offer_by_user_id === userId
  const payments = deal.contact_id
    ? (paymentsData?.payments ?? []).filter((p) => p.deal_id === deal.id).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    : []

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-2xl space-y-2.5 p-3 pb-6 sm:p-4">
        <section className={CARD}>
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[17px] font-semibold leading-tight text-[var(--text-h)]">{deal.deal_name}</h1>
              <p className="font-mono-num mt-1 text-[24px] font-bold leading-none text-[var(--accent-strong)]">₹{formatMoney(deal.deal_amount)}</p>
            </div>
            {canEdit && !editing && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                aria-label="Edit deal"
                title="Edit deal"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
              >
                <Pencil size={15} />
              </button>
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge tone={STATUS_TONE[deal.status]}>{deal.status}</Badge>
            {live && <DealPaymentBadge status={deal.payment_status} />}
          </div>
          {live && (
            <>
              <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${percent}%` }} />
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2">
                {[
                  { label: `Received (${percent}%)`, value: deal.net_paid_amount, tone: 'text-[var(--success)]' },
                  { label: 'Balance', value: deal.balance_amount, tone: deal.balance_amount > 0 ? 'text-[var(--warning)]' : 'text-[var(--text-h)]' },
                  { label: 'Refunded', value: deal.refunded_amount, tone: deal.refunded_amount > 0 ? 'text-[var(--error)]' : 'text-[var(--text-h)]' },
                ].map((x) => (
                  <div key={x.label} className="rounded-lg bg-[var(--bg)] px-2 py-1.5">
                    <dt className="text-[11px] text-[var(--text-muted)]">{x.label}</dt>
                    <dd className={`font-mono-num truncate text-[13.5px] font-semibold ${x.tone}`}>₹{formatMoney(x.value)}</dd>
                  </div>
                ))}
              </dl>
              {deal.balance_amount > 0 && deal.short_payment_reason && (
                <p className="mt-2 rounded-lg bg-[var(--warning-bg)] px-2.5 py-1.5 text-[12.5px] text-[var(--warning)]">
                  Reason: {deal.short_payment_reason}
                  {deal.expected_balance_date && ` · expected ${formatDate(deal.expected_balance_date, 'UTC')}`}
                </p>
              )}
            </>
          )}
        </section>

        {editing && (
          <section className={CARD}>
            <DealEditForm deal={deal} onDone={() => setEditing(false)} onDeleted={() => navigate('/deals', { replace: true })} />
          </section>
        )}

        <section className={`${CARD} flex items-center gap-3`}>
          <Avatar name={name} size={40} />
          <p className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--text-h)]">{name}</p>
          {deal.lead_id && (
            <button
              type="button"
              onClick={() => navigate(`/contacts/${deal.lead_id}?tab=deal`)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]"
            >
              <UserRound size={15} /> Contact
            </button>
          )}
        </section>

        <dl className="grid grid-cols-2 gap-2">
          <Fact icon={Package} color="#0d9488" label="Product">
            {deal.product_name ?? 'No product'}
          </Fact>
          <Fact icon={CalendarPlus} color="#2563eb" label="Created">
            {formatDate(deal.created_at)}
          </Fact>
          <Fact icon={User} color="#4f46e5" label="Closed by">
            {deal.offer_by_user_id ? staffName(staff, deal.offer_by_user_id) : '—'}
          </Fact>
          <Fact icon={Wallet} color="#c97a1a" label="Collected by">
            {deal.collector_staff_id ? staffName(staff, deal.collector_staff_id) : '—'}
          </Fact>
        </dl>

        <section className={CARD}>
          <h2 className="text-[13.5px] font-semibold text-[var(--text-h)]">Details</h2>
          <p className={`mt-1 whitespace-pre-wrap break-words text-[13.5px] ${deal.deal_details ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>{deal.deal_details || 'No details added.'}</p>
        </section>

        {paymentsData && (
          <section className={CARD}>
            <h2 className="text-[13.5px] font-semibold text-[var(--text-h)]">Payments ({payments.length})</h2>
            {payments.length === 0 ? (
              <p className="mt-1 text-[13px] text-[var(--text-muted)]">No payment recorded for this deal yet.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {payments.map((p) => {
                  const refund = p.kind === 'refund'
                  const Icon = refund ? RotateCcw : p.status === 1 ? IndianRupee : Clock
                  return (
                    <li key={p.id} className="flex items-center gap-2.5 rounded-xl bg-[var(--bg)] px-2.5 py-2">
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${refund ? 'bg-[var(--error-bg)] text-[var(--error)]' : 'bg-[var(--success-bg)] text-[var(--success)]'}`}>
                        <Icon size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--text-h)]">
                          {refund ? 'Refund' : 'Payment'} · {p.mop}
                        </p>
                        <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                          {formatDate(p.payment_date ?? p.created_at)}
                          {p.status !== 1 ? ' · not successful' : ''}
                          {p.notes ? ` · ${p.notes}` : ''}
                        </p>
                      </div>
                      <p className={`font-mono-num shrink-0 text-[14px] font-bold ${refund ? 'text-[var(--error)]' : 'text-[var(--text-h)]'}`}>
                        {refund ? '−' : ''}₹{formatMoney(p.amount)}
                      </p>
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
