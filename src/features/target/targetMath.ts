import type { CrmStaffTarget } from '@/api/crmApi'

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`

export function daysLeftIn(month: number, year: number): number | null {
  const now = new Date()
  if (now.getMonth() + 1 !== month || now.getFullYear() !== year) return null
  return new Date(year, month, 0).getDate() - now.getDate() + 1
}

/** Incentive (only once the target is reached) is the slab rate applied to the part of the collected amount that falls inside each slab. */
export function incentiveFor(target: CrmStaffTarget): number {
  // Nothing is paid until the collected amount reaches the target.
  if (!(target.target_amount > 0 && target.achieved_amount >= target.target_amount)) return 0
  const total = (target.incentive_slab ?? []).reduce((sum, slab) => {
    const inSlab = Math.max(0, Math.min(slab.to, target.achieved_amount) - Math.max(slab.from, 0))
    return sum + (inSlab * slab.rate) / 100
  }, 0)
  return Math.round(total)
}
