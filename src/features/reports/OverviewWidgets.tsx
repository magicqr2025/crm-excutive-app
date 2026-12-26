import { useState } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { CalendarField } from '@/components/ui/CalendarField'
import { rupees, pct, toDay } from '@/features/performance/performanceUtils'
import { useSubscriberGrowth, useTeamPerformance } from './reportQueries'
import { GrowthChart } from './GrowthChart'
import { AchievedBar, MonthSwitcher, QueryState } from './reportParts'

const box = 'space-y-3 rounded-2xl bg-[var(--surface)] p-3.5 ring-1 ring-[var(--border)]'

/** Target against collected for one month, per person with a target. */
export function TargetAchievedWidget() {
  const [period, setPeriod] = useState(() => ({ month: new Date().getMonth() + 1, year: new Date().getFullYear() }))
  const query = useTeamPerformance(period.month, period.year)
  const rows = (query.data?.staff ?? []).filter((s) => s.target).sort((a, b) => b.collected - a.collected)
  const target = rows.reduce((sum, s) => sum + (s.target?.target_amount ?? 0), 0)
  const collected = rows.reduce((sum, s) => sum + s.collected, 0)

  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-[var(--text-h)]">Target achieved</h2>
        <MonthSwitcher month={period.month} year={period.year} onChange={(month, year) => setPeriod({ month, year })} />
      </div>
      <QueryState query={query} empty={rows.length === 0 ? 'No targets set for this month.' : null}>
        <div>
          <p className="mb-1.5 text-[12.5px] text-[var(--text-muted)]">
            <span className="font-mono-num text-[18px] font-semibold text-[var(--text-h)]">{rupees(collected)}</span> of {rupees(target)} ({pct(collected, target)}%)
          </p>
          <AchievedBar collected={collected} target={target || null} />
        </div>
        <ul className="max-h-72 space-y-3 overflow-y-auto">
          {rows.map((s) => (
            <li key={s.staff_id}>
              <Link to={`/admin/performance/${s.staff_id}?month=${period.month}&year=${period.year}&tab=achievements`} className="block">
                <span className="mb-1 flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span className="truncate font-medium text-[var(--text-h)]">{s.name}</span>
                  <span className="shrink-0 font-mono-num text-[var(--text-muted)]">
                    {rupees(s.collected)} / {rupees(s.target?.target_amount ?? 0)}
                  </span>
                </span>
                <AchievedBar collected={s.collected} target={s.target?.target_amount ?? null} />
              </Link>
            </li>
          ))}
        </ul>
      </QueryState>
    </section>
  )
}

const RANGES = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'custom', label: 'Custom' },
] as const

export function SubscriberGrowthWidget() {
  const [range, setRange] = useState<(typeof RANGES)[number]['value']>('30d')
  const [custom, setCustom] = useState(() => {
    const now = new Date()
    return { from: toDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6)), to: toDay(now) }
  })
  // The server only counts back from today, 90 days at most, so custom dates are cut out of those.
  const query = useSubscriberGrowth(range === 'custom' ? '90d' : range)
  const all = query.data ?? []
  const points = range === 'custom' ? all.filter((p) => p.date >= custom.from && p.date <= custom.to) : all
  return (
    <section className={box}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-[var(--text-h)]">Subscriber growth</h2>
        <div className="flex max-w-full overflow-x-auto rounded-full bg-[var(--surface-hover)] p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              aria-pressed={range === r.value}
              onClick={() => setRange(r.value)}
              className={cn('h-8 shrink-0 whitespace-nowrap rounded-full px-3 text-[12px] font-medium', range === r.value ? 'bg-[var(--surface)] font-semibold text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)]')}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      {range === 'custom' && (
        <div>
          <div className="grid grid-cols-2 gap-2">
            {(['from', 'to'] as const).map((key) => (
              <CalendarField
                key={key}
                label={key === 'from' ? 'From' : 'To'}
                min={all[0]?.date}
                max={all[all.length - 1]?.date}
                value={custom[key]}
                onChange={(value) => setCustom((c) => ({ ...c, [key]: value }))}
              />
            ))}
          </div>
          <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">You can pick any dates in the last 90 days.</p>
        </div>
      )}
      <QueryState query={query} empty={points.length === 0 ? (range === 'custom' ? 'No data for these dates. Check that From is before To.' : 'Nothing to show yet.') : null}>
        <dl className="grid grid-cols-3 divide-x divide-[var(--border)] rounded-xl bg-[var(--surface-hover)] py-2 text-center">
          {[
            { label: 'Total', value: points[points.length - 1]?.total ?? 0, sign: '', color: 'var(--text-h)' },
            { label: 'Gained', value: points.reduce((sum, p) => sum + p.gained, 0), sign: '+', color: 'var(--success)' },
            { label: 'Dropped', value: points.reduce((sum, p) => sum + p.dropped, 0), sign: '−', color: 'var(--error)' },
          ].map((f) => (
            <div key={f.label} className="flex min-w-0 flex-col-reverse px-1">
              <dt className="text-[11px] text-[var(--text-muted)]">{f.label}</dt>
              <dd className="truncate font-mono-num text-[18px] font-semibold leading-tight" style={{ color: f.value ? f.color : 'var(--text-h)' }}>
                {f.value ? f.sign : ''}
                {f.value.toLocaleString('en-IN')}
              </dd>
            </div>
          ))}
        </dl>
        {points.length > 0 && <GrowthChart key={`${range}:${points[0].date}:${points.length}`} points={points} />}
      </QueryState>
    </section>
  )
}
