import { apiRequest, apiRequestWithMeta } from '@/lib/apiClient'
import { crmSessionAuthHeaders } from '@/lib/crmSessionClient'
import { toPageResult, type PageResult } from '@/lib/paging'

// Collect payments, served by crmbackend's /crm/collect-payments. Same endpoints as orm-whatsapp. The client pays by
// UPI / bank on the public pay page and enters the reference; an admin or manager approves it.

export interface PaymentSetup {
  /** Names the business's general payment page. */
  slug: string
  enabled: boolean
  business_name: string | null
  logo_url: string | null
  address: string | null
  gstin: string | null
  support_phone: string | null
  support_email: string | null
  account_holder: string | null
  bank_name: string | null
  account_number: string | null
  ifsc: string | null
  branch: string | null
  upi_id: string | null
  upi_name: string | null
  /** The business's own UPI QR picture. The pay page shows it until there is an amount to build a QR with. */
  qr_image_url: string | null
  instructions: string | null
  default_expiry_hours: number
}

/** The server blanks any text field left out of a save, so a save always carries all of them. */
export type PaymentSetupInput = Omit<PaymentSetup, 'slug'>

/** open / disabled / expired are a link nobody has paid on yet; the rest follow review. */
export type PaymentLinkState = 'open' | 'disabled' | 'expired' | 'submitted' | 'approved' | 'rejected'

export type PaymentLinkStatus = 'open' | 'submitted' | 'approved' | 'rejected'

export interface PaymentLinkRow {
  id: string
  token: string
  /** 'open' = a payment sent through the business's general page, not a link someone made. */
  source: 'staff' | 'open'
  state: PaymentLinkState
  status: PaymentLinkStatus
  contact_id: string | null
  contact_name: string | null
  amount: number | null
  note: string | null
  created_by_name: string | null
  expires_at: string | null
  payer_name: string | null
  payer_phone: string | null
  paid_amount: number | null
  method: 'upi' | 'bank' | null
  upi_ref_last5: string | null
  bank_ref: string | null
  bank_name: string | null
  paid_on: string | null
  payer_note: string | null
  submitted_at: string | null
  review_note: string | null
  created_at: string
}

export interface CreatePaymentLinkInput {
  contact_id?: string
  amount?: number
  note?: string
  /** hours from now; null = never expires; left out = the business default */
  expires_in_hours?: number | null
}

const send = <T>(path: string, method: 'POST' | 'PUT', body: unknown) => apiRequest<T>(path, { method, headers: crmSessionAuthHeaders(), body: JSON.stringify(body) })

export function fetchPaymentSetup() {
  return apiRequest<PaymentSetup | null>('/crm/collect-payments/settings', { headers: crmSessionAuthHeaders() })
}

export const savePaymentSetup = (input: PaymentSetupInput) => send<PaymentSetup>('/crm/collect-payments/settings', 'PUT', input)

export async function fetchPaymentLinksPage(opts: { page: number; status?: PaymentLinkStatus }): Promise<PageResult<PaymentLinkRow>> {
  const params = new URLSearchParams({ page: String(opts.page), per_page: '20' })
  if (opts.status) params.set('status', opts.status)
  const result = await apiRequestWithMeta<PaymentLinkRow[], { awaiting_count: number }>(`/crm/collect-payments/links?${params}`, { headers: crmSessionAuthHeaders() })
  return toPageResult(result.data, result.meta, { awaiting_count: result.awaiting_count ?? 0 })
}

export const createPaymentLink = (input: CreatePaymentLinkInput) => send<PaymentLinkRow>('/crm/collect-payments/links', 'POST', input)

export const setPaymentLinkDisabled = (id: string, disabled: boolean) =>
  send<PaymentLinkRow>(`/crm/collect-payments/links/${encodeURIComponent(id)}`, 'PUT', { disabled })

export const reviewPaymentLink = (id: string, input: { decision: 'approve' | 'reject'; contact_id?: string; note?: string }) =>
  send<PaymentLinkRow>(`/crm/collect-payments/links/${encodeURIComponent(id)}/review`, 'POST', input)
