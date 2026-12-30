import { useState } from 'react'
import { Target } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { PageLoader } from '@/components/ui/Spinner'
import { useMyTarget } from '@/api/queries'
import { useAuthStore } from '@/store/useAuthStore'
import { MonthPicker } from './MonthPicker'
import { TargetView } from './TargetView'

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }))

export function TargetPage() {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())
  const name = useAuthStore((s) => s.user?.name) || 'You'
  const { data: target, isLoading } = useMyTarget(month, year)
  const monthLabel = `${MONTHS[month - 1]} ${year}`

  return (
    <div className="flex h-full flex-col overflow-y-auto bg-[var(--bg)]">
      <PageHeader title="My target" />

      <div className="px-3 pb-6 pt-3 md:px-6">
        <div className="mx-auto mb-2.5 w-full max-w-4xl">
          <MonthPicker
            month={month}
            year={year}
            onChange={(m, y) => {
              setMonth(m)
              setYear(y)
            }}
          />
        </div>
        {isLoading ? (
          <PageLoader label="Loading your target…" />
        ) : target ? (
          <TargetView target={target} month={month} year={year} monthLabel={monthLabel} name={name} />
        ) : (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
              <Target size={22} />
            </span>
            <p className="text-[14px] font-semibold text-[var(--text-h)]">No target set for {monthLabel}</p>
            <p className="max-w-sm text-[13px] text-[var(--text-muted)]">Your admin sets a monthly target and incentive slabs. It will show up here once it’s added.</p>
          </div>
        )}
      </div>
    </div>
  )
}
