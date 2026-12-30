import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useMyTarget } from '@/api/queries'
import { Dial } from '@/features/target/TargetView'
import { daysLeftIn, incentiveFor, inr } from '@/features/target/targetMath'

/** Home: this month against target, what it has earned and the days left. Tapping it opens the achievements. */
export function MyMonthCard({ toPerformance }: { toPerformance: boolean }) {
  const now = new Date()
  const month = now.getMonth() + 1
  const year = now.getFullYear()
  const { data: target, isLoading, isError } = useMyTarget(month, year)
  // Nothing to show while loading, or if it could not be read.
  if (isLoading || isError) return null

  const monthLabel = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const link = toPerformance ? { to: '/performance', state: { tab: 'achievements' } } : { to: '/target' }
  const shell = 'relative block overflow-hidden rounded-3xl bg-[#1b1433] p-5 text-white shadow-[0_18px_40px_-22px_rgba(27,20,51,0.9)] transition-transform active:scale-[0.99] motion-reduce:transition-none'
  const heading = (
    <span className="flex items-center justify-between gap-2">
      <span className="text-[12px] font-semibold uppercase tracking-[0.14em] text-violet-200">My month · {monthLabel}</span>
      <ChevronRight size={18} aria-hidden className="shrink-0 text-violet-200" />
    </span>
  )

  if (!target) {
    return (
      <Link {...link} className={shell}>
        {heading}
        <span className="mt-3 block text-[14px] text-violet-100">No target set for this month yet. Tap to see your sales and payments.</span>
      </Link>
    )
  }

  const achieved = target.achieved_amount
  const due = Math.max(0, target.target_amount - achieved)
  const pct = target.target_amount > 0 ? (achieved / target.target_amount) * 100 : 0
  const reached = target.target_amount > 0 && due === 0
  const incentive = incentiveFor(target)
  const daysLeft = daysLeftIn(month, year)
  const perDay = daysLeft && due > 0 ? due / daysLeft : null

  return (
    <Link {...link} className={shell}>
      <span aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-60 w-60 rounded-full bg-[radial-gradient(circle,rgba(139,108,255,0.4),transparent_65%)]" />
      <span className="relative block">
        {heading}
        <span className="mt-3 block">
          <Dial pct={pct} reached={reached} slabs={target.incentive_slab ?? []} target={target.target_amount} />
        </span>
        <span className="mt-3 block text-center">
          <span className="block text-[34px] font-bold leading-none tracking-tight tabular-nums">{inr(achieved)}</span>
          <span className="mt-1.5 block text-[13px] text-violet-200">
            collected of <span className="font-semibold text-white">{inr(target.target_amount)}</span> · {reached ? 'Target reached' : `${inr(due)} to go`}
          </span>
        </span>
        <span className="mt-4 grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 pt-3 text-center">
          <Fact label="Days left" value={daysLeft !== null ? String(daysLeft) : '—'} />
          <Fact label="Needed per day" value={perDay !== null ? inr(perDay) : reached ? 'Done' : '—'} />
          <Fact label="Still to collect" value={inr(target.pending_amount)} />
        </span>
        {/* What the month pays so far: base salary plus any incentive unlocked. */}
        <span className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/10 px-4 py-3">
          <span className="text-[12px] text-violet-200">
            Earned this month
            <span className="block text-[11.5px]">Incentive {inr(incentive)}</span>
          </span>
          <span className="text-[22px] font-bold tabular-nums">{inr(target.base_salary + incentive)}</span>
        </span>
      </span>
    </Link>
  )
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <span className="block min-w-0 px-1.5">
      <span className="block text-[11px] leading-tight text-violet-200">{label}</span>
      <span className="mt-1 block truncate text-[15px] font-semibold tabular-nums">{value}</span>
    </span>
  )
}
