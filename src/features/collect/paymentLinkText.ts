import type { PaymentLinkRow } from '@/api/collectApi'

export const inr = (n: number | null | undefined) => (n == null ? '—' : `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`)

/** "UPI · ref ending 12345" / "Bank transfer · ref ABC123", for a submitted payment. */
export function referenceText(l: PaymentLinkRow): string {
  if (l.method === 'upi') return `UPI · ref ending ${l.upi_ref_last5 ?? '—'}`
  if (l.method === 'bank') return `Bank transfer · ref ${l.bank_ref ?? '—'}${l.bank_name ? ` (${l.bank_name})` : ''}`
  return ''
}

export function paymentMessage(url: string, amount: number | null, customer: string | null | undefined) {
  return `Hi${customer ? ` ${customer}` : ''}, please complete your payment${amount ? ` of ${inr(amount)}` : ''} using this secure link: ${url}`
}
