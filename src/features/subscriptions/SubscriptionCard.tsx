import { Ban, CalendarClock, IndianRupee, Pencil, Phone, RefreshCw, ThumbsDown } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import type { CrmSubscription } from '@/api/crmApi'
import { telHref } from '@/lib/whatsapp'
import { canReceivePayment, daysLeftLabel, daysLeftTone, formatAmount, formatDate, lostReasonLabel } from './subscriptionUi'

const ICON = 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]'

interface SubscriptionCardProps {
  subscription: CrmSubscription
  onRenew: (subscription: CrmSubscription) => void
  onLost: (subscription: CrmSubscription) => void
  onPayment: (subscription: CrmSubscription) => void
  /** Admin only. Given for every card; shown on running and expired terms. */
  onEdit?: (subscription: CrmSubscription) => void
  onCancel?: (subscription: CrmSubscription) => void
}

export function SubscriptionCard({ subscription: sub, onRenew, onLost, onPayment, onEdit, onCancel }: SubscriptionCardProps) {
  const canRenew = sub.status === 'active' || sub.status === 'expired'
  const urgent = sub.status === 'active' && sub.days_left !== null && sub.days_left <= 3

  const paidShare = sub.amount ? Math.min(100, Math.round((sub.paid_amount / sub.amount) * 100)) : 0
  const manage = canRenew && (onEdit || onCancel)

  return (
    <article className={`space-y-2 rounded-2xl border bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ${urgent ? 'border-[var(--error)]' : 'border-[var(--border)]'}`}>
      <div className="flex items-center gap-2.5">
        <Avatar name={sub.name ?? 'Unknown'} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{sub.name ?? 'Unknown customer'}</p>
          <p className="truncate text-[12px] text-[var(--text-muted)]">
            {sub.product_name ?? 'No product'}
            {onEdit && sub.salesperson_name ? ` · ${sub.salesperson_name}` : ''}
          </p>
        </div>
        <Badge tone={daysLeftTone(sub)}>{daysLeftLabel(sub)}</Badge>
      </div>

      <p className="flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
        <CalendarClock size={13} aria-hidden /> {formatDate(sub.start_date)} → {formatDate(sub.end_date)}
      </p>

      {sub.amount !== null && (
        <div className="space-y-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
            <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${paidShare}%` }} />
          </div>
          <p className="flex flex-wrap justify-between gap-x-3 text-[12px] text-[var(--text-muted)]">
            <span>
              <span className="font-mono-num text-[14px] font-semibold text-[var(--text-h)]">{formatAmount(sub.amount)}</span> · Received {formatAmount(sub.paid_amount)}
            </span>
            {(sub.balance ?? 0) > 0 && <span className="font-semibold text-[var(--warning)]">Due {formatAmount(sub.balance)}</span>}
          </p>
        </div>
      )}
      {sub.status === 'lost' && <p className="text-[12px] text-[var(--text-muted)]">Not renewing: {lostReasonLabel(sub.lost_reason)}</p>}
      {sub.notes && <p className="whitespace-pre-wrap break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-h)]">{sub.notes}</p>}

      {(sub.contact_phone || canRenew || canReceivePayment(sub)) && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border)] pt-2">
          {canRenew && (
            <button type="button" onClick={() => onRenew(sub)} className="flex h-9 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-[12.5px] font-semibold text-white">
              <RefreshCw size={14} /> Renew
            </button>
          )}
          {canReceivePayment(sub) && (
            <button type="button" onClick={() => onPayment(sub)} aria-label="Record payment" title="Record payment" className="flex h-9 items-center gap-1 rounded-full bg-[var(--accent-bg)] px-3.5 text-[12.5px] font-semibold text-[var(--accent-strong)]">
              <IndianRupee size={14} /> Payment
            </button>
          )}
          <span className="ml-auto flex items-center gap-1.5">
            {sub.contact_phone && (
              <a href={telHref(sub.contact_phone)} aria-label="Call" title="Call" className={ICON}>
                <Phone size={15} />
              </a>
            )}
            {canRenew && (
              <button type="button" onClick={() => onLost(sub)} aria-label="Not interested" title="Not interested" className={ICON}>
                <ThumbsDown size={15} />
              </button>
            )}
            {manage && onEdit && (
              <button type="button" onClick={() => onEdit(sub)} aria-label="Edit" title="Edit" className={ICON}>
                <Pencil size={15} />
              </button>
            )}
            {manage && onCancel && (
              <button type="button" onClick={() => onCancel(sub)} aria-label="Cancel subscription" title="Cancel subscription" className={`${ICON} !text-[var(--error)]`}>
                <Ban size={15} />
              </button>
            )}
          </span>
        </div>
      )}
    </article>
  )
}
