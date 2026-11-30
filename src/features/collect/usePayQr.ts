import type { PaymentLinkRow } from '@/api/collectApi'
import { usePaymentSetupFresh } from './collectQueries'
import { buildUpiPayUri, UPI_ID_PATTERN } from './upiText'

export interface PayQr {
  uri: string
  amount: number
  upiId: string
}

/** The UPI QR for one link's amount, or null when there should be none. Only an unpaid link with an amount gets one. */
export function usePayQr(link: PaymentLinkRow | null): PayQr | null {
  const { data: setup, isFetchedAfterMount, isError } = usePaymentSetupFresh()
  // The UPI ID decides where the money goes, so a saved copy from earlier is not trusted.
  if (!link || !setup || !isFetchedAfterMount || isError || !setup.enabled) return null
  const upiId = setup.upi_id?.trim() ?? ''
  if (link.state !== 'open' || !link.amount || !UPI_ID_PATTERN.test(upiId)) return null
  const name = setup.upi_name || setup.business_name || 'Payee'
  return { uri: buildUpiPayUri({ upiId, name, amount: link.amount, note: link.note }), amount: link.amount, upiId }
}
