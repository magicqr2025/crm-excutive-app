import { bossRequest } from '@/lib/ownerAuthClient'

// The plan and business calls of the Business Admin (boss) service. They need the owner's sign-in, so a staff
// login can't use them.

export interface PlanLimits {
  softwares?: string[] | null
  allowedSoftwares?: string[] | null
  channelLimits?: Record<string, number | null> | null
  maxBusinesses?: number | null
}

export interface BossPlan {
  id: string
  name: string
  description?: string | null
  price: string | number
  currency?: string | null
  billingInterval?: string | null
  isFree?: boolean
  limits?: PlanLimits | null
}

export interface MySubscription {
  id: string
  status: string
  paymentStatus?: string | null
  autopayEnabled?: boolean
  isExpired?: boolean
  isTrial?: boolean
  trialDays?: number | null
  daysRemaining?: number | null
  startedAt?: string | null
  currentPeriodEnd?: string | null
  plan?: BossPlan | null
  usage?: { businesses?: number } | null
}

export const SUBSCRIPTION_KEY = ['boss-subscription'] as const

/** null when the account has no subscription. */
export const fetchMySubscription = () => bossRequest<MySubscription | null>('/subscriptions/me')

export interface NewBusiness {
  name: string
  category?: string
  phone?: string
  email?: string
  website?: string
  addressLine1?: string
  city?: string
  state?: string
  postalCode?: string
  country?: string
  description?: string
}

export const createBusiness = (business: NewBusiness) => bossRequest<unknown>('/businesses', { method: 'POST', body: JSON.stringify(business) })
