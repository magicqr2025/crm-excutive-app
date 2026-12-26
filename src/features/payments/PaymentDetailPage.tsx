import { useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { CalendarDays, CalendarPlus, ChevronRight, Handshake, Pencil, Repeat, User, UserRound, Wallet, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import { usePayments, useStaffList } from '@/api/queries'
import { staffName } from '@/features/meetings/meetingUi'
import { formatDate } from '@/lib/dateFormat'
import { useAuthStore } from '@/store/useAuthStore'
import { CorrectPaymentDialog } from './admin/CorrectPaymentDialog'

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

/** Everything about one payment or refund. */
export function PaymentDetailPage() {
  const { paymentId = '' } = useParams()
  const navigate = useNavigate()
  // There is no single-payment request, so it is picked from the payments this person may see.
  const { data, isLoading, error } = usePayments()
  const payment = data?.payments.find((p) => p.id === paymentId)
  const { data: staff = [] } = useStaffList()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [correcting, setCorrecting] = useState(false)

  if (isLoading) return <PageLoader />
  if (!payment) {
    return (
      <p className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">
        {error instanceof Error ? error.message : 'Could not open this payment. It may not exist, or you may not have access to it.'}
      </p>
    )
  }

  const name = payment.contact_name ?? 'Unknown contact'
  const refund = payment.kind === 'refund'
  const voided = payment.status === 0
  const credited = payment.credited_staff_name ?? (payment.credited_staff_id ? staffName(staff, payment.credited_staff_id) : '—')

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-2xl space-y-2.5 p-3 pb-6 sm:p-4">
        <section className={`${CARD} relative text-center`}>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setCorrecting(true)}
              aria-label={`Correct or void this ${refund ? 'refund' : 'payment'}`}
              title="Correct or void"
              className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
            >
              <Pencil size={15} />
            </button>
          )}
          <p className="text-[12px] font-medium text-[var(--text-muted)]">{refund ? 'Refund' : 'Payment'}</p>
          <p className={`font-mono-num mt-1 text-[30px] font-bold leading-none ${refund ? 'text-[var(--error)]' : 'text-[var(--text-h)]'} ${voided ? 'line-through opacity-60' : ''}`}>
            {refund ? '−' : ''}₹{payment.amount.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </p>
          <div className="mt-2 flex justify-center">{voided ? <Badge tone="warning">Voided</Badge> : refund ? <Badge tone="error">Refund</Badge> : <Badge tone="success">Paid</Badge>}</div>
        </section>

        <section className={`${CARD} flex items-center gap-3`}>
          <Avatar name={name} size={40} />
          <p className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--text-h)]">{name}</p>
          {payment.lead_id && (
            <button
              type="button"
              onClick={() => navigate(`/contacts/${payment.lead_id}?tab=payment`)}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]"
            >
              <UserRound size={15} /> Contact
            </button>
          )}
        </section>

        {payment.deal_id && (
          <button type="button" onClick={() => navigate(`/deals/${payment.deal_id}`)} className={`${CARD} flex w-full items-center gap-2.5 text-left`}>
            <Handshake size={17} className="shrink-0 text-[var(--accent-strong)]" />
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--text-h)]">{payment.deal_name ?? 'View the deal'}</span>
            <ChevronRight size={16} className="shrink-0 text-[var(--text-muted)]" />
          </button>
        )}

        <dl className="grid grid-cols-2 gap-2">
          <Fact icon={Wallet} color="#1fa971" label="Mode">
            {payment.mop}
          </Fact>
          <Fact icon={CalendarDays} color="#c97a1a" label={refund ? 'Refunded on' : 'Paid on'}>
            {formatDate(payment.payment_date ?? payment.created_at, 'UTC')}
          </Fact>
          <Fact icon={User} color="#4f46e5" label={refund ? 'Deducted from' : 'Credited to'}>
            {credited}
          </Fact>
          <Fact icon={UserRound} color="#db2777" label="Assigned to">
            {payment.assign_to_staff_id ? staffName(staff, payment.assign_to_staff_id) : '—'}
          </Fact>
          <Fact icon={CalendarPlus} color="#2563eb" label="Entered on">
            {formatDate(payment.created_at)}
          </Fact>
          {payment.subscription_name && (
            <Fact icon={Repeat} color="#0d9488" label="Subscription">
              {payment.subscription_name}
            </Fact>
          )}
        </dl>

        <section className={CARD}>
          <h2 className="text-[13.5px] font-semibold text-[var(--text-h)]">Notes</h2>
          <p className={`mt-1 whitespace-pre-wrap break-words text-[13.5px] ${payment.notes ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>{payment.notes || 'No notes added.'}</p>
        </section>
      </div>
      {isAdmin && correcting && <CorrectPaymentDialog payment={payment} onClose={() => setCorrecting(false)} />}
    </div>
  )
}
