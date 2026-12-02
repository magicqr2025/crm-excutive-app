import type { BossPlan, MySubscription } from '@/api/accountApi'

const INTERVAL_UNIT: Record<string, string> = { monthly: 'per month', yearly: 'per year', one_time: 'one time' }
const CHANNEL_NAMES: Record<string, string> = { facebook: 'Meta (Facebook and Instagram)' }
const SOFTWARE_NAMES: Record<string, string> = {
  erp: 'Enterprise ERP',
  crm: 'Intelligent CRM',
  hrm: 'Smart HRM & Payroll',
  appointment: 'Appointment Booking',
  appointments: 'Appointment Booking',
  ecommerce: 'Commerce Cloud',
}

const rupees = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 })

export function priceOf(plan: BossPlan) {
  const price = Number(plan.price || 0)
  const isFree = Boolean(plan.isFree || price === 0)
  return {
    isFree,
    main: isFree ? 'Free' : `${plan.currency || '₹'}${rupees.format(price)}`,
    unit: isFree ? 'forever' : (INTERVAL_UNIT[plan.billingInterval ?? ''] ?? 'per month'),
  }
}

export const channelLabel = (key: string) => CHANNEL_NAMES[key] ?? key.charAt(0).toUpperCase() + key.slice(1)
export const softwareLabel = (key: string) => SOFTWARE_NAMES[key] ?? key

/** The next date a monthly or yearly plan comes due, when the server doesn't say. For information only. */
export function nextRenewal(startedAt: string | null | undefined, interval: string | null | undefined): Date | null {
  if (!startedAt || interval === 'one_time') return null
  const next = new Date(startedAt)
  if (Number.isNaN(next.getTime())) return null
  const now = new Date()
  while (next <= now) {
    if (interval === 'yearly') next.setFullYear(next.getFullYear() + 1)
    else next.setMonth(next.getMonth() + 1)
  }
  return next
}

export const effectiveStatus = (sub: MySubscription) => (sub.isExpired ? 'expired' : sub.status)
