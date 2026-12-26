import type { DealStatus } from '@/api/crmApi'

export const STATUS_TONE: Record<DealStatus, 'success' | 'error' | 'accent'> = {
  accepted: 'success',
  canceled: 'error',
  created: 'accent',
}

export const STATUS_OPTIONS: DealStatus[] = ['created', 'accepted', 'canceled']

export function formatMoney(n: number) {
  return n.toLocaleString(undefined, { maximumFractionDigits: 0 })
}
