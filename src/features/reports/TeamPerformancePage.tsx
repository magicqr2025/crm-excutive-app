import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowDownWideNarrow, Bell, CalendarCheck, Check, ChevronRight, Handshake, MessageCircle, Pencil, PhoneCall, Target, UserPlus, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'
import type { CrmMyPerformance } from '@/api/crmApi'
import { pct, rupees } from '@/features/performance/performanceUtils'
import { TargetDialog, type TargetSubject } from './TargetDialog'
import { TeamActivitySection } from './TeamActivitySection'
import { TeamChatsList } from './TeamChatsList'
import { useTeamChats, useTeamPerformance } from './reportQueries'
import { AchievedBar, MonthSwitcher, QueryState } from './reportParts'
import { targetFigures } from './targetMath'
import { monthFromParams } from './reportMonth'

type View = 'activity' | 'salary' | 'chats'

const VIEWS: { value: View; label: string }[] = [
  { value: 'activity', label: 'Activity' },
  { value: 'salary', label: 'Salary & target' },
  { value: 'chats', label: 'WhatsApp chats' },
]

const SORTS = {
  collected: { label: 'Sales collected', value: (s: CrmMyPerformance) => s.collected },
  calls: { label: 'Calls', value: (s: CrmMyPerformance) => s.calls.total },
  meetings: { label: 'Meetings attended', value: (s: CrmMyPerformance) => s.meetings.attended },
  leads: { label: 'New leads', value: (s: CrmMyPerformance) => s.leads.new_this_month },
}
type SortKey = keyof typeof SORTS

interface Stat {
  label: string
  value: string
  sub: string
  icon: LucideIcon
  color: string
  tone?: string
  onClick?: () => void
  active?: boolean
}

function StatTile({ stat }: { stat: Stat }) {
  const Icon = stat.icon
  const Tag = stat.onClick ? 'button' : 'div'
  return (
    <Tag
      {...(stat.onClick ? { type: 'button' as const, onClick: stat.onClick, 'aria-pressed': stat.active } : {})}
      className="flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border-2 px-1 py-2.5 text-center"
      style={{ background: `color-mix(in srgb, ${stat.color} ${stat.active ? 16 : 7}%, transparent)`, borderColor: stat.active ? stat.color : 'transparent' }}
    >
      <Icon size={17} aria-hidden style={{ color: stat.color }} />
      <span className={cn('max-w-full truncate font-mono-num font-semibold leading-tight', stat.value.length > 7 ? 'text-[15px]' : 'text-[19px]')} style={{ color: stat.tone ?? 'var(--text-h)' }}>
        {stat.value}
      </span>
      <span className="text-[11.5px] font-medium leading-tight text-[var(--text-h)]">{stat.label}</span>
      <span className="text-[10.5px] leading-tight text-[var(--text-muted)]">{stat.sub}</span>
    </Tag>
  )
}

function Figures({ items }: { items: { label: string; value: string | number; tone?: 'error' }[] }) {
  return (
    <dl className="grid grid-cols-3 rounded-xl bg-[var(--surface-hover)] p-1">
      {items.map((i) => (
        <div key={i.label} className="min-w-0 px-1 py-1 text-center">
          <dd className={cn('truncate font-mono-num text-[14.5px] font-semibold', i.tone === 'error' ? 'text-[var(--error)]' : 'text-[var(--text-h)]')}>{i.value}</dd>
          <dt className="truncate text-[11px] text-[var(--text-muted)]">{i.label}</dt>
        </div>
      ))}
    </dl>
  )
}

export function TeamPerformancePage() {
  // The month and view live in the address, so coming back from a staff page keeps them.
  const [params, setParams] = useSearchParams()
  const { month, year } = monthFromParams(params)
  const view: View = VIEWS.find((v) => v.value === params.get('view'))?.value ?? 'activity'
  const [sort, setSort] = useState<SortKey>('collected')
  const [sorting, setSorting] = useState(false)
  const [editing, setEditing] = useState<TargetSubject | null>(null)
  const query = useTeamPerformance(month, year)
  const chats = useTeamChats(true)

  const setQuery = (next: Record<string, string>) => setParams((p) => ({ ...Object.fromEntries(p), ...next }), { replace: true })

  const staff = [...(query.data?.staff ?? [])].sort((a, b) => SORTS[sort].value(b) - SORTS[sort].value(a) || a.name.localeCompare(b.name))
  const sum = (pick: (s: CrmMyPerformance) => number) => staff.reduce((total, s) => total + pick(s), 0)
  const calls = sum((s) => s.calls.total)
  const collected = sum((s) => s.collected)
  const target = sum((s) => s.target?.target_amount ?? 0)
  const overdue = sum((s) => s.followups.overdue)
  const deals = sum((s) => s.deals.count)

  const waiting = chats.data?.waiting_on_us ?? 0
  const share = target > 0 ? pct(collected, target) : 0
  const stats: Stat[] = [
    { label: 'New leads', value: sum((s) => s.leads.new_this_month).toLocaleString(), sub: 'this month', icon: UserPlus, color: '#db2777' },
    { label: 'Calls', value: calls.toLocaleString(), sub: `${pct(sum((s) => s.calls.connected), calls)}% connected`, icon: PhoneCall, color: '#16a36a' },
    { label: 'Meetings attended', value: sum((s) => s.meetings.attended).toLocaleString(), sub: `${sum((s) => s.meetings.upcoming)} upcoming`, icon: CalendarCheck, color: '#2563eb' },
    { label: 'Follow-ups overdue', value: overdue.toLocaleString(), sub: 'right now', icon: Bell, color: '#d97706', tone: overdue > 0 ? 'var(--error)' : undefined },
    { label: 'Deals booked', value: rupees(sum((s) => s.deals.booked_amount)), sub: `${deals} deal${deals === 1 ? '' : 's'}`, icon: Handshake, color: '#9333ea' },
    {
      label: 'WhatsApp chats open',
      value: (chats.data?.total ?? 0).toLocaleString(),
      sub: waiting ? `${waiting} waiting on us` : 'Tap to view',
      icon: MessageCircle,
      color: '#0d9488',
      tone: waiting ? 'var(--warning)' : undefined,
      onClick: () => setQuery({ view: 'chats' }),
      active: view === 'chats',
    },
  ]

  const edit = (s: CrmMyPerformance) => setEditing({ staffId: s.staff_id, name: s.name, month, year, collected: s.collected, current: s.target })

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 px-3 pb-8 pt-3 md:px-6">
        <div className="flex justify-center">
          <MonthSwitcher month={month} year={year} onChange={(m, y) => setQuery({ month: String(m), year: String(y) })} />
        </div>

        <QueryState query={query} empty={query.data && staff.length === 0 ? 'No active staff yet. Add staff to see their performance.' : null}>
          <section aria-label="Sales collected" className="rounded-2xl p-4 text-white" style={{ background: 'linear-gradient(135deg, var(--accent), var(--accent-strong))' }}>
            <p className="text-[12px] font-medium opacity-90">Sales collected</p>
            <p className="font-mono-num text-[28px] font-semibold leading-tight">{rupees(collected)}</p>
            {target > 0 && (
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25">
                <div className="h-full rounded-full bg-white" style={{ width: `${Math.min(100, share)}%` }} />
              </div>
            )}
            <p className="mt-1.5 text-[12px] opacity-90">{target > 0 ? `${share}% of ${rupees(target)} target` : 'No targets set'}</p>
          </section>

          <div className="grid grid-cols-3 gap-2 lg:grid-cols-6">
            {stats.map((stat) => (
              <StatTile key={stat.label} stat={stat} />
            ))}
          </div>

          <div role="tablist" className="grid grid-cols-3 border-b border-[var(--border)]">
            {VIEWS.map((v) => (
              <button
                key={v.value}
                type="button"
                role="tab"
                aria-selected={view === v.value}
                onClick={() => setQuery({ view: v.value })}
                className={cn('-mb-px min-h-11 border-b-[3px] px-1 text-[13px] font-semibold', view === v.value ? 'border-[var(--accent)] text-[var(--accent-strong)]' : 'border-transparent text-[var(--text-muted)]')}
              >
                {v.label}
              </button>
            ))}
          </div>

          {view === 'chats' ? (
            <TeamChatsList />
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[var(--text-h)]">Staff ({staff.length})</h2>
                <button type="button" onClick={() => setSorting(true)} className="flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--surface)] px-3.5 text-[12.5px] font-semibold text-[var(--text-h)] ring-1 ring-[var(--border)]">
                  <ArrowDownWideNarrow size={15} aria-hidden className="text-[var(--accent-strong)]" />
                  {SORTS[sort].label}
                </button>
              </div>

              <ul className="grid grid-cols-1 items-stretch gap-3 md:grid-cols-2">
                {staff.map((s) => {
                  const figures = s.target ? targetFigures(s.target.base_salary, s.target.target_amount, s.collected, s.target.incentive_slab ?? []) : null
                  return (
                    <li key={s.staff_id} className="flex flex-col gap-2.5 rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
                      <Link
                        to={`/admin/performance/${s.staff_id}?month=${month}&year=${year}${view === 'salary' ? '&tab=achievements' : ''}`}
                        className="group flex min-h-10 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                      >
                        <Avatar name={s.name} size={36} />
                        <span className="min-w-0 flex-1 truncate text-[14.5px] font-semibold text-[var(--text-h)]">{s.name}</span>
                        <span className="text-[12px] font-medium text-[var(--accent-strong)]">Details</span>
                        <ChevronRight size={16} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
                      </Link>

                      {view === 'activity' ? (
                        <Figures
                          items={[
                            { label: 'New leads', value: s.leads.new_this_month },
                            { label: 'Calls', value: s.calls.total },
                            { label: 'Meetings', value: s.meetings.attended },
                          ]}
                        />
                      ) : (
                        <>
                          <AchievedBar collected={s.collected} target={s.target?.target_amount ?? null} />
                          <Figures
                            items={[
                              { label: 'Base salary', value: s.target ? rupees(s.target.base_salary) : '—' },
                              { label: 'Target', value: s.target ? rupees(s.target.target_amount) : '—' },
                              { label: 'Collected', value: rupees(s.collected) },
                              { label: 'Booked', value: rupees(s.deals.booked_amount) },
                              { label: 'Pending', value: rupees(s.deals.pending_amount) },
                              { label: 'Incentive', value: figures ? rupees(figures.incentive) : '—' },
                              { label: 'Final salary', value: figures ? rupees(figures.finalSalary) : '—' },
                              { label: 'Target left', value: figures ? rupees(figures.due) : '—', tone: figures && figures.due > 0 ? 'error' : undefined },
                            ]}
                          />
                          {s.collected_from_earlier_months > 0 && (
                            <p className="text-[11.5px] text-[var(--text-muted)]">Collected includes {rupees(s.collected_from_earlier_months)} from earlier months’ deals.</p>
                          )}
                          {s.target?.carried_forward && <p className="text-[11.5px] text-[var(--text-muted)]">Target carried forward from an earlier month.</p>}
                          <button type="button" onClick={() => edit(s)} className="mt-auto flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-bg)] text-[13px] font-semibold text-[var(--accent-strong)]">
                            {s.target ? <Pencil size={14} aria-hidden /> : <Target size={14} aria-hidden />}
                            {s.target ? 'Edit target' : 'Set target'}
                          </button>
                        </>
                      )}
                    </li>
                  )
                })}
              </ul>

              <p className="text-[12px] text-[var(--text-muted)]">
                Sales collected is money received that month, after refunds. Targets and incentives use it.
              </p>
              <div className="border-t border-[var(--border)] pt-3">
                <TeamActivitySection />
              </div>
            </>
          )}
        </QueryState>
      </div>
      {sorting && (
        <Dialog open onClose={() => setSorting(false)} variant="sheet" className="sm:max-w-xs">
          <Dialog.Header>
            <Dialog.Title>Sort staff by</Dialog.Title>
            <Dialog.CloseButton onClose={() => setSorting(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1 px-2 py-2">
            {(Object.keys(SORTS) as SortKey[]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={sort === key}
                onClick={() => {
                  setSort(key)
                  setSorting(false)
                }}
                className={cn('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px]', sort === key ? 'bg-[var(--accent-bg)] font-semibold text-[var(--accent-strong)]' : 'text-[var(--text-h)]')}
              >
                <span className="flex-1">{SORTS[key].label}</span>
                {sort === key && <Check size={16} aria-hidden />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
      {editing && <TargetDialog subject={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}
