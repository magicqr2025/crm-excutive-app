import { PageLoader } from '@/components/ui/Spinner'
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Download, IndianRupee, Pencil, Plus, SlidersHorizontal, Undo2 } from 'lucide-react'
import { useAuthStore } from '@/store/useAuthStore'
import { CorrectPaymentDialog } from './admin/CorrectPaymentDialog'
import { RefundDialog } from './admin/RefundDialog'
import { exportPayments, exportPending } from './admin/exportPayments'
import { PageHeader } from '@/components/layout/PageHeader'
import { Badge } from '@/components/ui/Badge'
import { SearchBox } from '@/components/ui/SearchBox'
import { InfiniteScrollFooter } from '@/components/ui/InfiniteScrollFooter'
import { Input } from '@/components/ui/Input'
import { Avatar } from '@/components/ui/Avatar'
import { useToast } from '@/components/ui/useToast'
import { useDeals, useMyTargets, usePaymentsPage, usePendingSubscriptions } from '@/api/queries'
import type { CrmPayment } from '@/api/crmApi'
import { formatDate } from '@/lib/dateFormat'

const MOP_FILTERS = ['Cash', 'UPI', 'Bank Transfer', 'Card', 'Other']
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }),
}))
const SELECT_CLASSES =
  'h-10 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm text-[var(--text-h)] outline-none transition-colors focus:border-[var(--accent-border)]'

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const todayInput = () => new Date().toLocaleDateString('en-CA')
const dateText = (iso: string) => formatDate(iso, 'UTC')

// The chosen month's progress, measured on money actually received (not deal value).
function TargetStrip({ month, year }: { month: number; year: number }) {
  const { data: targets } = useMyTargets()
  const current = targets?.find((t) => t.target_year === year && t.target_month === month)
  if (!current || current.target_amount <= 0) return null
  const pct = Math.max(0, Math.min(100, Math.round((current.achieved_amount / current.target_amount) * 100)))
  const left = Math.max(0, current.target_amount - current.achieved_amount)
  return (
    <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-[13px] font-semibold text-[var(--text-h)]">My target</p>
        <p className="font-mono-num text-[13px] text-[var(--text-h)]">
          {inr(current.achieved_amount)} <span className="text-[var(--text-muted)]">/ {inr(current.target_amount)}</span>
        </p>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--surface)]">
        <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-[11.5px] leading-snug text-[var(--text-muted)]">
        {left > 0 ? `${inr(left)} left to collect. ` : 'Target reached. '}
        Only money received counts.
        {current.pending_amount > 0 && ` ${inr(current.pending_amount)} is still due on deals you closed this month.`}
      </p>
    </div>
  )
}

interface PendingRow {
  key: string
  contactId: string
  client: string
  label: string
  total: number
  received: number
  balance: number
  expected: string | null
  expectedLabel: string
  reason: string | null
  subscriptionId?: string
}

export function PaymentsPage() {
  const navigate = useNavigate()
  const now = new Date()
  const { show } = useToast()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [refunding, setRefunding] = useState(false)
  const [correcting, setCorrecting] = useState<CrmPayment | null>(null)
  const [exporting, setExporting] = useState(false)

  // The tab is in the address, so Back from a payment returns to the list it was opened from.
  const [searchParams, setSearchParams] = useSearchParams()
  const tab: 'payments' | 'pending' = searchParams.get('tab') === 'pending' ? 'pending' : 'payments'
  const setTab = (next: 'payments' | 'pending') => setSearchParams(next === 'pending' ? { tab: next } : {}, { replace: true })
  const [search, setSearch] = useState('')
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const [mop, setMop] = useState('')
  const [kind, setKind] = useState<'' | 'payment' | 'refund'>('')
  const { items: payments, total, summary, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } = usePaymentsPage({
    search: search || undefined,
    month,
    year,
    mop: mop || undefined,
    kind: kind || undefined,
  })
  const { data: dealsData, isLoading: dealsLoading } = useDeals()
  // Subscriptions sold straight from the payment form have no deal, so they are listed separately.
  const { data: pendingSubs = [], isLoading: subsLoading } = usePendingSubscriptions()

  const [filtersOpen, setFiltersOpen] = useState(false)

  function logForPending(row: PendingRow) {
    navigate('/payments/new', { state: { contactId: row.contactId, contactName: row.client, subscriptionId: row.subscriptionId } })
  }

  function openPayment(payment: CrmPayment) {
    navigate(`/payments/${payment.id}`)
  }

  const pendingDeals = (dealsData?.deals ?? []).filter((d) => d.status !== 'canceled' && d.balance_amount > 0)
  // One list for both: unpaid deals and unpaid subscriptions, soonest due first.
  const pending: PendingRow[] = [
    ...pendingDeals.map(
      (d): PendingRow => ({
        key: 'deal-' + d.id,
        contactId: d.contact_id,
        client: d.contact_name ?? 'Unknown client',
        label: d.deal_name,
        total: d.deal_amount,
        received: d.net_paid_amount,
        balance: d.balance_amount,
        expected: d.expected_balance_date ? d.expected_balance_date.slice(0, 10) : null,
        expectedLabel: 'Expected by',
        reason: d.short_payment_reason ?? null,
      }),
    ),
    ...pendingSubs.map(
      (s): PendingRow => ({
        key: 'sub-' + s.id,
        contactId: s.contact_id,
        client: s.name ?? 'Unknown client',
        label: 'Subscription: ' + (s.product_name ?? 'Subscription'),
        total: s.amount ?? 0,
        received: s.paid_amount,
        balance: s.balance ?? 0,
        // A subscription is due by the time its term ends.
        expected: s.end_date,
        expectedLabel: 'Term ends',
        reason: null,
        subscriptionId: s.id,
      }),
    ),
  ].sort((a, b) => (a.expected ?? '9999').localeCompare(b.expected ?? '9999'))
  const pendingTotal = pending.reduce((sum, r) => sum + r.balance, 0)
  const today = todayInput()

  async function exportCsv() {
    setExporting(true)
    try {
      if (tab === 'pending') exportPending(pending)
      else await exportPayments({ search: search || undefined, month, year, mop: mop || undefined, kind: kind || undefined })
    } catch (err) {
      show({ title: err instanceof Error ? err.message : "Couldn't export", tone: 'error' })
    } finally {
      setExporting(false)
    }
  }

  const tool = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border disabled:opacity-50'
  const plain = 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]'
  const period = `${MONTHS[month - 1].label} ${year}`
  const narrowed = Boolean(mop || kind) || month !== now.getMonth() + 1 || year !== now.getFullYear()
  const onPending = tab === 'pending'

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="Payments" />
      <div className="space-y-2.5 p-3 sm:p-4">
        {/* The headline figure for the tab being looked at. */}
        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3 py-2.5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white">
              <IndianRupee size={19} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-mono-num truncate text-[20px] font-bold leading-tight text-[var(--text-h)]">{inr(onPending ? pendingTotal : (summary?.success_amount ?? 0))}</p>
              <p className="truncate text-[12px] font-medium text-[var(--text-muted)]">
                {onPending ? `Still to collect · ${pending.length} item${pending.length === 1 ? '' : 's'}` : `Net collected · ${period}`}
              </p>
            </div>
            <button type="button" onClick={() => navigate('/payments/new')} aria-label="Log payment" title="Log payment" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)]">
              <Plus size={19} />
            </button>
          </div>
          {!onPending && (
            <dl className="mt-2 grid grid-cols-3 gap-2">
              {[
                { label: 'Received', value: inr(summary?.received_amount ?? 0), tone: 'text-[var(--success)]' },
                { label: 'Refunds', value: inr(summary?.refunded_amount ?? 0), tone: 'text-[var(--error)]' },
                { label: 'Entries', value: total.toLocaleString(), tone: 'text-[var(--text-h)]' },
              ].map((x) => (
                <div key={x.label} className="rounded-lg bg-[var(--surface)] px-2 py-1.5">
                  <dt className="text-[11px] text-[var(--text-muted)]">{x.label}</dt>
                  <dd className={`font-mono-num truncate text-[13.5px] font-semibold ${x.tone}`}>{x.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>

        <div className="flex gap-1.5" role="group" aria-label="List">
          {(
            [
              { value: 'payments', label: 'All payments' },
              { value: 'pending', label: `Pending${pending.length ? ` (${pending.length})` : ''}` },
            ] as const
          ).map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={tab === t.value}
              onClick={() => setTab(t.value)}
              className={`h-9 flex-1 rounded-full border text-[13px] font-semibold ${tab === t.value ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]'}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(!onPending || isAdmin) && (
          <div className="flex items-center justify-end gap-1.5">
            {!onPending && (
              <>
                <div className="min-w-0 flex-1 [&>form]:max-w-none">
                  <SearchBox value={search} onSubmit={setSearch} placeholder="Search by contact or method…" />
                </div>
                <button
                  type="button"
                  onClick={() => setFiltersOpen((v) => !v)}
                  aria-expanded={filtersOpen}
                  aria-label="Filters"
                  title="Month, mode and type"
                  className={`${tool} ${filtersOpen || narrowed ? 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]' : plain}`}
                >
                  <SlidersHorizontal size={16} />
                </button>
              </>
            )}
            {isAdmin && (
              <>
                <button type="button" onClick={() => setRefunding(true)} aria-label="Record refund" title="Record refund" className={`${tool} ${plain}`}>
                  <Undo2 size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => void exportCsv()}
                  disabled={exporting || (onPending ? dealsLoading || subsLoading || pending.length === 0 : isLoading || total === 0)}
                  aria-label={exporting ? 'Exporting' : 'Export CSV'}
                  title="Export CSV"
                  className={`${tool} ${plain}`}
                >
                  <Download size={16} className={exporting ? 'animate-pulse' : ''} />
                </button>
              </>
            )}
          </div>
        )}

        {!onPending && filtersOpen && (
          <div className="grid grid-cols-2 gap-2">
            <select value={month} onChange={(e) => setMonth(Number(e.target.value))} className={SELECT_CLASSES} aria-label="Month">
              {MONTHS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || now.getFullYear())} aria-label="Year" />
            <select value={mop} onChange={(e) => setMop(e.target.value)} className={SELECT_CLASSES} aria-label="Payment mode">
              <option value="">All modes</option>
              {MOP_FILTERS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <select value={kind} onChange={(e) => setKind(e.target.value as '' | 'payment' | 'refund')} className={SELECT_CLASSES} aria-label="Type">
              <option value="">Payments & refunds</option>
              <option value="payment">Payments only</option>
              <option value="refund">Refunds only</option>
            </select>
          </div>
        )}

        <TargetStrip month={month} year={year} />

        {onPending ? (
          dealsLoading || subsLoading ? (
            <PageLoader />
          ) : pending.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">Nothing pending — every deal and subscription is paid in full.</p>
          ) : (
            <div className="space-y-2">
              {pending.map((row) => {
                const overdue = row.expected !== null && row.expected < today
                return (
                  <div
                    key={row.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/payments/pending/${row.key}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && e.target === e.currentTarget) navigate(`/payments/pending/${row.key}`)
                    }}
                    className={`cursor-pointer rounded-2xl border bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)] ${overdue ? 'border-[var(--error-border)]' : 'border-[var(--border)]'}`}>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={row.client} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold leading-tight text-[var(--text-h)]">{row.client}</p>
                        <p className="truncate text-[12px] text-[var(--text-muted)]">{row.label}</p>
                      </div>
                      <p className="font-mono-num shrink-0 text-[15px] font-bold text-[var(--warning)]">{inr(row.balance)}</p>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                      <div className="h-full rounded-full bg-[var(--success)]" style={{ width: `${row.total > 0 ? Math.max(0, Math.min(100, (row.received / row.total) * 100)) : 0}%` }} />
                    </div>
                    <div className="mt-1.5 flex items-end gap-2">
                      <div className="min-w-0 flex-1 text-[12px] text-[var(--text-muted)]">
                        <p>
                          Received {inr(row.received)} of {inr(row.total)}
                        </p>
                        {row.expected && (
                          <p className={overdue ? 'font-medium text-[var(--error)]' : ''}>
                            {row.expectedLabel} {dateText(row.expected)}
                            {overdue && ' · overdue'}
                          </p>
                        )}
                        {row.reason && <p className="truncate">{row.reason}</p>}
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          logForPending(row)
                        }}
                        className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full bg-[var(--accent-bg)] px-3 text-[12.5px] font-semibold text-[var(--accent-strong)]">
                        <Plus size={15} /> Log payment
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )
        ) : (
          <>
            {search && !isLoading && (
              <p className="text-[12px] text-[var(--text-muted)]">
                {total} {total === 1 ? 'result' : 'results'} for “{search}”
              </p>
            )}
            {isLoading ? (
              <PageLoader />
            ) : payments.length === 0 ? (
              <p className="py-8 text-center text-[13px] text-[var(--text-muted)]">{search ? `No results for “${search}”.` : 'No payments match these filters.'}</p>
            ) : (
              <div className="space-y-2">
                {payments.map((payment) => {
                  const isRefund = payment.kind === 'refund'
                  const voided = payment.status === 0
                  return (
                    <div
                      key={payment.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => openPayment(payment)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.target === e.currentTarget) openPayment(payment)
                      }}
                      className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2.5 shadow-[var(--shadow-sm)]"
                    >
                      <Avatar name={payment.contact_name ?? 'Unknown contact'} size={36} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold leading-tight text-[var(--text-h)]">{payment.contact_name ?? 'Unknown contact'}</p>
                        <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                          {payment.subscription_name ? `Subscription: ${payment.subscription_name} · ` : ''}
                          {payment.mop} · {dateText(payment.payment_date ?? payment.created_at)}
                        </p>
                        {isAdmin && payment.credited_staff_name && (
                          <p className="truncate text-[11.5px] text-[var(--text-muted)]">
                            {isRefund ? 'Deducted from' : 'Credited to'} {payment.credited_staff_name}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className={`font-mono-num text-[14px] font-bold ${isRefund ? 'text-[var(--error)]' : 'text-[var(--text-h)]'} ${voided ? 'line-through opacity-60' : ''}`}>
                          {isRefund ? '−' : ''}
                          {inr(payment.amount)}
                        </span>
                        {voided ? <Badge tone="warning">Voided</Badge> : isRefund ? <Badge tone="error">Refund</Badge> : <Badge tone="success">Paid</Badge>}
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setCorrecting(payment)
                          }}
                          aria-label={`Correct or void this ${isRefund ? 'refund' : 'payment'}`}
                          title="Correct or void"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-hover)]"
                        >
                          <Pencil size={13} />
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
            <InfiniteScrollFooter hasNextPage={Boolean(hasNextPage)} isFetchingNextPage={isFetchingNextPage} onLoadMore={() => void fetchNextPage()} />
          </>
        )}
      </div>
      {isAdmin && refunding && <RefundDialog onClose={() => setRefunding(false)} />}
      {isAdmin && correcting && <CorrectPaymentDialog key={correcting.id} payment={correcting} onClose={() => setCorrecting(null)} />}
    </div>
  )
}
