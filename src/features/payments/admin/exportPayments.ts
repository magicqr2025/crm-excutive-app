import { fetchAllPayments, type PaymentFilters } from '@/api/crmApi'
import { downloadCsv, safeText } from '@/lib/csv'
import { formatDate } from '@/lib/dateFormat'

/** The list as filtered on screen, every page of it. Same columns as orm-whatsapp's export. */
export async function exportPayments(filters: PaymentFilters & { month: number; year: number }) {
  const rows = await fetchAllPayments(filters)
  downloadCsv(`payments-${filters.year}-${String(filters.month).padStart(2, '0')}.csv`, [
    ['Date', 'Client', 'Deal / Subscription', 'Mode', 'Type', 'Amount', 'Credited to', 'Status', 'Notes'],
    ...rows.map((p) => [
      formatDate(p.payment_date ?? p.created_at, 'UTC'),
      safeText(p.contact_name),
      safeText(p.deal_name ?? p.subscription_name),
      safeText(p.mop),
      p.kind === 'refund' ? 'Refund' : 'Payment',
      p.kind === 'refund' ? -p.amount : p.amount,
      safeText(p.credited_staff_name),
      p.status === 0 ? 'Voided' : 'Counted',
      safeText(p.notes),
    ]),
  ])
}

export interface PendingExportRow {
  client: string
  label: string
  total: number
  received: number
  balance: number
  expected: string | null
  reason: string | null
}

export function exportPending(rows: PendingExportRow[]) {
  downloadCsv('pending-balances.csv', [
    ['Client', 'Deal / Subscription', 'Value', 'Received', 'Balance', 'Expected by', 'Reason'],
    ...rows.map((r) => [safeText(r.client), safeText(r.label), r.total, r.received, r.balance, r.expected ?? '', safeText(r.reason)]),
  ])
}
