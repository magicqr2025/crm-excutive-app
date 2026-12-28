import { useState, type ReactNode } from 'react'
import { BellRing, CalendarClock, Check, Clock, Handshake, IndianRupee, MessageSquareText, Pencil, Phone, PhoneCall, Plus, Undo2 } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { PageLoader } from '@/components/ui/Spinner'
import type { CrmActivityEntry, CrmCallLog, CrmDeal, CrmFollowup, CrmMeeting, CrmPayment } from '@/api/crmApi'
import { MeetingCard } from '@/features/meetings/MeetingCard'
import { CompleteFollowupDialog, RescheduleFollowupDialog } from '@/features/followups/FollowupDialogs'
import { DealPaymentBadge, DealPaymentSummary } from '@/features/payments/DealPaymentSummary'
import { formatDate } from '@/lib/dateFormat'
import { formatDate as formatIstDate, formatTime as formatIstTime } from '@/lib/followupFormat'
import { cn, formatTalkTime } from '@/lib/utils'
import { DEAL_STATUS_LABEL, KIND_COLOR } from './leadConstants'
import { callConnected, followupInstant, formatRupees, whenLabel } from './leadMath'

// What each tab of a lead's page shows. Lists are newest first; every list has its own "add" button so the
// tab works on its own, not only through the quick-add row.

/* ---------------- shared bits ---------------- */

function Card({ title, icon: Icon, color, action, children, className }: { title: string; icon: typeof Phone; color: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3', className)}>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-h)]">
          <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
            <Icon size={14} />
          </span>
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function LinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="h-8 shrink-0 rounded-lg px-2 text-[13px] font-medium text-[var(--accent-strong)] hover:bg-[var(--accent-bg)]">
      {children}
    </button>
  )
}

function AddButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-[13.5px] font-semibold text-[var(--ink)] hover:bg-[var(--accent-strong)]"
    >
      <Plus size={15} /> {children}
    </button>
  )
}

function Empty({ icon: Icon, text }: { icon: typeof Phone; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-[var(--radius-card)] border border-dashed border-[var(--border)] px-4 py-8 text-center">
      <Icon size={20} className="text-[var(--text-muted)]" />
      <p className="text-[13px] text-[var(--text-muted)]">{text}</p>
    </div>
  )
}

function TabHead({ count, noun, action }: { count: number; noun: string; action: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2">
      <p className="text-[13px] text-[var(--text-muted)]">
        <span className="font-mono-num text-[var(--text-h)]">{count}</span> {noun}
      </p>
      {action}
    </div>
  )
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })

/* ---------------- Overview ---------------- */

interface OverviewTabProps {
  calls: CrmCallLog[]
  deals: CrmDeal[]
  discussions: CrmActivityEntry[]
  statusName: (id: string | null) => string | null
  onOpenTab: (tab: 'calls' | 'deal') => void
  loading: boolean
}

export function OverviewTab({ calls, deals, discussions, statusName, onOpenTab, loading }: OverviewTabProps) {
  const lastCall = calls[0]
  const liveDeals = deals.filter((d) => d.status !== 'canceled')
  const dealValue = liveDeals.reduce((s, d) => s + d.deal_amount, 0)
  const received = liveDeals.reduce((s, d) => s + d.net_paid_amount, 0)
  const balance = liveDeals.reduce((s, d) => s + Math.max(0, d.balance_amount), 0)

  if (loading) return <PageLoader />

  // Only what has something to say. Adding is done by the buttons above and the note box below, and what is
  // waiting (meetings, follow-ups) is under the card at the top.
  return (
    <div className="grid gap-2 md:grid-cols-2 md:gap-3">
      {lastCall && (
        <Card title="Last call" icon={PhoneCall} color={KIND_COLOR.call} action={<LinkButton onClick={() => onOpenTab('calls')}>All {calls.length}</LinkButton>}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={callConnected(lastCall) ? 'success' : 'error'}>{callConnected(lastCall) ? 'Connected' : 'Not connected'}</Badge>
            <span className="text-[12px] text-[var(--text-muted)]">{whenLabel(new Date(lastCall.occurred_at))}</span>
          </div>
          {lastCall.remark && <p className="mt-1 text-[13px] text-[var(--text-h)]">{lastCall.remark}</p>}
          {statusName(lastCall.lead_status_id) && <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">Set to {statusName(lastCall.lead_status_id)}</p>}
        </Card>
      )}

      {liveDeals.length > 0 && (
        <Card title="Money" icon={Handshake} color={KIND_COLOR.deal} action={<LinkButton onClick={() => onOpenTab('deal')}>View</LinkButton>}>
          <dl className="grid grid-cols-3 gap-2">
            {[
              { label: 'Deal', value: dealValue, tone: 'text-[var(--text-h)]' },
              { label: 'Received', value: received, tone: 'text-[var(--success)]' },
              { label: 'Balance', value: balance, tone: balance > 0 ? 'text-[var(--warning)]' : 'text-[var(--text-h)]' },
            ].map((x) => (
              <div key={x.label} className="rounded-lg bg-[var(--bg)] px-2 py-1.5">
                <dt className="text-[11px] text-[var(--text-muted)]">{x.label}</dt>
                <dd className={cn('font-mono-num truncate text-[13.5px] font-semibold', x.tone)}>{formatRupees(x.value)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      )}

      {discussions.length > 0 && (
        <Card title="Notes" icon={MessageSquareText} color={KIND_COLOR.note}>
          <ul className="space-y-1.5">
            {discussions.slice(0, 3).map((d) => (
              <li key={d.id} className="rounded-lg bg-[var(--bg)] px-2.5 py-1.5">
                <p className="whitespace-pre-wrap text-[13px] text-[var(--text-h)]">{d.summary.replace(/^Discussion updated:\s*/, '')}</p>
                <p className="text-[11px] text-[var(--text-muted)]">{whenLabel(new Date(d.created_at))}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}

/* ---------------- Calls ---------------- */

export function CallsTab({ calls, loading, statusName }: { calls: CrmCallLog[]; loading: boolean; statusName: (id: string | null) => string | null }) {
  if (loading) return <PageLoader />
  if (calls.length === 0) return <Empty icon={PhoneCall} text="No calls logged for this lead yet." />
  return (
    <ul className="space-y-2">
      {calls.map((log) => {
        const ok = callConnected(log)
        const status = statusName(log.lead_status_id)
        return (
          <li key={log.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Badge tone={ok ? 'success' : 'error'}>{ok ? 'Connected' : 'Not connected'}</Badge>
                {log.source === 'device_sync' && <Badge tone="neutral">From phone</Badge>}
              </span>
              <span className="font-mono-num text-[12px] text-[var(--text-muted)]">
                {formatDate(log.occurred_at)} · {timeOf(log.occurred_at)}
              </span>
            </div>
            {log.remark && <p className="mt-1.5 text-[13.5px] text-[var(--text-h)]">{log.remark}</p>}
            <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-[var(--text-muted)]">
              {log.reason && <span>Reason: {log.reason}</span>}
              {status && <span>Status: {status}</span>}
              {log.duration_seconds ? <span>Talk time {formatTalkTime(log.duration_seconds)}</span> : null}
              {log.followup_date && (
                <span>
                  Next follow-up {formatIstDate(log.followup_date)}
                  {log.followup_time ? ` · ${formatIstTime(log.followup_time)}` : ''}
                </span>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

/* ---------------- Follow-ups ---------------- */

export function FollowupsTab({ followups, onAdd }: { followups: CrmFollowup[]; onAdd: () => void }) {
  const [completing, setCompleting] = useState<CrmFollowup | null>(null)
  const [rescheduling, setRescheduling] = useState<CrmFollowup | null>(null)
  const [now] = useState(() => Date.now())
  const sorted = [...followups].sort((a, b) => (followupInstant(a)?.getTime() ?? 0) - (followupInstant(b)?.getTime() ?? 0))

  return (
    <>
      <TabHead count={followups.length} noun={followups.length === 1 ? 'open follow-up' : 'open follow-ups'} action={<AddButton onClick={onAdd}>Follow-up</AddButton>} />
      {sorted.length === 0 ? (
        <Empty icon={BellRing} text="No open follow-ups. Book one so this client gets a call back." />
      ) : (
        <ul className="space-y-2">
          {sorted.map((f) => {
            const at = followupInstant(f)
            const overdue = at !== null && at.getTime() < now
            return (
              <li key={f.id} className="flex flex-col gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-[15px] font-semibold text-[var(--text-h)]">{at ? whenLabel(at) : formatIstDate(f.followup_date)}</span>
                    {overdue && <Badge tone="error">Overdue</Badge>}
                  </p>
                  {f.note && <p className="mt-1 text-[13px] text-[var(--text)]">{f.note}</p>}
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setRescheduling(f)} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] px-4 text-[13px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)] sm:flex-none">
                    <Clock size={14} /> Reschedule
                  </button>
                  <button type="button" onClick={() => setCompleting(f)} className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--success)] px-4 text-[13px] font-semibold text-[var(--ink)] hover:brightness-110 sm:flex-none">
                    <Check size={14} /> Complete
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <CompleteFollowupDialog followup={completing} onClose={() => setCompleting(null)} />
      <RescheduleFollowupDialog followup={rescheduling} onClose={() => setRescheduling(null)} />
    </>
  )
}

/* ---------------- Meetings ---------------- */

export function MeetingsTab({ meetings, loading, userId, isAdmin, onAdd, onOpen }: { meetings: CrmMeeting[]; loading: boolean; userId: string; isAdmin: boolean; onAdd: () => void; onOpen: (id: string) => void }) {
  return (
    <>
      <TabHead count={meetings.length} noun={meetings.length === 1 ? 'meeting' : 'meetings'} action={<AddButton onClick={onAdd}>Meeting</AddButton>} />
      {loading ? (
        <PageLoader />
      ) : meetings.length === 0 ? (
        <Empty icon={CalendarClock} text="No meetings with this client yet." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {meetings.map((m) => (
            <MeetingCard key={m.id} meeting={m} userId={userId} isAdmin={isAdmin} onOpen={() => onOpen(m.id)} />
          ))}
        </div>
      )}
    </>
  )
}

/* ---------------- Deals ---------------- */

const DEAL_TONE = { created: 'accent', accepted: 'success', canceled: 'error' } as const

export function DealsTab({ deals, loading, onAdd, onEdit, onPay }: { deals: CrmDeal[]; loading: boolean; onAdd: () => void; onEdit: (deal: CrmDeal) => void; onPay: () => void }) {
  return (
    <>
      <TabHead count={deals.length} noun={deals.length === 1 ? 'deal' : 'deals'} action={<AddButton onClick={onAdd}>Deal</AddButton>} />
      {loading ? (
        <PageLoader />
      ) : deals.length === 0 ? (
        <Empty icon={Handshake} text="No deals yet. Add one when the client is ready to buy." />
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {deals.map((deal) => (
            <li key={deal.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-[14.5px] font-semibold text-[var(--text-h)]">{deal.deal_name}</p>
                  {deal.product_name && <p className="text-[12px] text-[var(--text-muted)]">{deal.product_name}</p>}
                </div>
                <button type="button" onClick={() => onEdit(deal)} aria-label="Edit deal" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                  <Pencil size={14} />
                </button>
              </div>
              <p className="mt-1.5 font-mono-num text-[18px] font-semibold text-[var(--text-h)]">{formatRupees(deal.deal_amount)}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Badge tone={DEAL_TONE[deal.status]}>{DEAL_STATUS_LABEL[deal.status]}</Badge>
                {deal.status !== 'canceled' && <DealPaymentBadge status={deal.payment_status} />}
              </div>
              <DealPaymentSummary deal={deal} />
              {deal.deal_details && <p className="mt-1.5 text-[12.5px] text-[var(--text)]">{deal.deal_details}</p>}
              {deal.status !== 'canceled' && deal.balance_amount > 0 && (
                <button type="button" onClick={onPay} className="mt-2.5 inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                  <IndianRupee size={13} /> Add payment
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

/* ---------------- Payments ---------------- */

export function PaymentsTab({
  payments,
  loading,
  onAdd,
  onRefund,
  onCorrect,
}: {
  payments: CrmPayment[]
  loading: boolean
  onAdd: () => void
  /** Admin only, and only when some deal has money to return. */
  onRefund?: () => void
  /** Admin only. */
  onCorrect?: (payment: CrmPayment) => void
}) {
  return (
    <>
      <TabHead
        count={payments.length}
        noun={payments.length === 1 ? 'entry' : 'entries'}
        action={
          <div className="flex gap-2">
            {onRefund && (
              <button type="button" onClick={onRefund} className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 text-[13px] font-medium text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                <Undo2 size={14} /> Refund
              </button>
            )}
            <AddButton onClick={onAdd}>Payment</AddButton>
          </div>
        }
      />
      {loading ? (
        <PageLoader />
      ) : payments.length === 0 ? (
        <Empty icon={IndianRupee} text="No money received from this client yet." />
      ) : (
        <ul className="space-y-2">
          {payments.map((p) => {
            const refund = p.kind === 'refund'
            const voided = p.status === 0
            return (
              <li key={p.id} className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <div className="min-w-0">
                  <p className={cn('font-mono-num text-[16px] font-semibold', refund ? 'text-[var(--error)]' : 'text-[var(--text-h)]', voided && 'line-through opacity-60')}>
                    {refund ? '−' : ''}
                    {p.currency === 'INR' ? formatRupees(p.amount) : `${p.currency} ${p.amount.toLocaleString()}`}
                  </p>
                  <p className="mt-0.5 text-[12px] text-[var(--text-muted)]">
                    {p.mop}
                    {p.payment_date ? ` · ${formatDate(p.payment_date, 'UTC')}` : ''}
                    {p.subscription_name ? ` · ${p.subscription_name}` : ''}
                  </p>
                  {p.notes && <p className="mt-1 text-[12.5px] text-[var(--text)]">{p.notes}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {voided ? <Badge tone="warning">Voided</Badge> : refund ? <Badge tone="error">Refund</Badge> : <Badge tone="success">Paid</Badge>}
                  {onCorrect && (
                    <button type="button" onClick={() => onCorrect(p)} aria-label="Correct or void" title="Correct or void" className="flex h-10 w-10 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
