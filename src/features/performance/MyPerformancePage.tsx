import { useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Activity, CalendarDays, Check, ChevronDown, MessageCircle, PhoneCall, Target, type LucideIcon } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Avatar } from '@/components/ui/Avatar'
import { CalendarField } from '@/components/ui/CalendarField'
import { PageHeader } from '@/components/layout/PageHeader'
import type { PerformancePeriod } from '@/api/crmApi'
import { cn } from '@/lib/utils'
import { ActivityTab } from './ActivityTab'
import { AchievementsTab } from './AchievementsTab'
import { ChatsTab } from './ChatsTab'
import { InteractionsTab } from './InteractionsTab'
import { monthOptions, rangeForAllMonths, rangeForMonth, rangeForPreset, toDay } from './performanceUtils'

type TabId = 'interactions' | 'achievements' | 'whatsapp' | 'activity'

const TABS: { value: TabId; label: string; short: string; icon: LucideIcon }[] = [
  { value: 'interactions', label: 'Client Interactions', short: 'Clients', icon: PhoneCall },
  { value: 'achievements', label: 'Monthly Achievements', short: 'Target', icon: Target },
  { value: 'whatsapp', label: 'WhatsApp Chats', short: 'Chats', icon: MessageCircle },
  { value: 'activity', label: 'Activity', short: 'Activity', icon: Activity },
]

// Inside the chosen month: the whole month, a quick range, or exact days.
type Sub = 'month' | 'today' | 'yesterday' | 'week' | 'custom'

const rangeLabel = ({ from, to }: { from: string; to: string }) => {
  const fmt = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`
}

const chipClass = (active: boolean) =>
  cn(
    'h-9 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] font-semibold',
    active ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
  )

/**
 * The signed-in staff member's own numbers, laid out like the admin app's staff page: client interactions,
 * monthly achievements (target, pay, deals, payments) and open WhatsApp chats — plus an activity summary.
 */
export function MyPerformancePage({
  viewing,
}: {
  /** An admin looking at a staff member, opened on a month and tab. Leave out for your own page. */
  viewing?: { id: string; name: string; monthKey: string; tab: 'interactions' | 'achievements'; backTo: string }
}) {
  const months = useMemo(() => {
    const list = monthOptions()
    const wanted = viewing?.monthKey
    if (!wanted || list.some((m) => m.value === wanted)) return list
    // A month outside the last 12 (e.g. next month, for setting a target) is added to the list.
    const [y, m] = wanted.split('-').map(Number)
    return [{ value: wanted, label: new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) }, ...list]
  }, [viewing?.monthKey])
  // Home's "my month" card opens straight on Achievements.
  const location = useLocation()
  const [tab, setTab] = useState<TabId>(viewing?.tab ?? ((location.state as { tab?: string } | null)?.tab === 'achievements' ? 'achievements' : 'interactions'))
  // 'YYYY-MM', or 'all' for the last 12 months added together.
  const [monthKey, setMonthKey] = useState(viewing?.monthKey ?? monthOptions()[0].value)
  const [sub, setSub] = useState<Sub>('month')
  const today = toDay(new Date())
  const [pickingMonth, setPickingMonth] = useState(false)
  const [custom, setCustom] = useState({ from: today, to: today })

  const isAll = monthKey === 'all'
  // Achievements are always one calendar month; "all months" shows the current one there.
  const achievementsKey = isAll ? monthOptions()[0].value : monthKey
  const [achYear, achMonth] = achievementsKey.split('-').map(Number)
  const monthName = (key: string) => months.find((m) => m.value === key)?.label ?? key
  const wholeLabel = isAll ? 'All months' : `Whole ${new Date(achYear, achMonth - 1, 1).toLocaleDateString(undefined, { month: 'long' })}`

  // Computed once per choice: a fresh Date on every render would change the query key and refetch forever.
  const range = useMemo(() => {
    if (sub === 'today') return rangeForPreset('today')
    if (sub === 'yesterday') return rangeForPreset('yesterday')
    if (sub === 'week') return rangeForPreset('7d')
    if (sub === 'custom') return custom.from && custom.to && custom.from <= custom.to ? custom : rangeForMonth(achievementsKey)
    return isAll ? rangeForAllMonths() : rangeForMonth(monthKey)
  }, [sub, custom, monthKey, isAll, achievementsKey])

  // A whole month asks by month so meetings later in it still count; everything else asks by day range.
  const period: PerformancePeriod = sub === 'month' && !isAll ? { month: achMonth, year: achYear } : range
  const periodLabel = sub === 'month' ? (isAll ? 'the last 12 months' : monthName(monthKey)) : rangeLabel(range)

  const chips: { value: Sub; label: string }[] = [
    { value: 'month', label: wholeLabel },
    { value: 'today', label: 'Today' },
    { value: 'yesterday', label: 'Yesterday' },
    { value: 'week', label: 'Last 7 days' },
    { value: 'custom', label: 'Custom' },
  ]

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <PageHeader title={viewing ? viewing.name : 'My Performance'} />

      <div className="mx-auto w-full max-w-4xl shrink-0 space-y-2.5 px-3 pt-3 md:px-6">
        {viewing && (
          <div className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
            <Avatar name={viewing.name} size={46} />
            <div className="min-w-0">
              <p className="truncate text-[16px] font-semibold text-[var(--text-h)]">{viewing.name}</p>
              <p className="text-[12px] text-[var(--text-muted)]">Staff report</p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setPickingMonth(true)}
          aria-label={`Month: ${isAll ? 'All months' : monthName(monthKey)}`}
          className="flex w-full items-center gap-2.5 rounded-2xl bg-[linear-gradient(120deg,var(--accent),var(--accent-strong))] px-3 py-2.5 text-left text-white shadow-[var(--shadow-sm)]"
        >
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/20">
            <CalendarDays size={17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-tight">{isAll ? 'All months (last 12)' : monthName(monthKey)}</span>
            <span className="block truncate text-[11.5px] text-white/85">Showing {tab === 'achievements' ? monthName(achievementsKey) : periodLabel}</span>
          </span>
          <ChevronDown size={18} aria-hidden />
        </button>
        <div className="grid grid-cols-4 gap-1.5" role="tablist">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              role="tab"
              aria-selected={tab === t.value}
              aria-label={t.label}
              title={t.label}
              onClick={() => setTab(t.value)}
              className={cn(
                'flex min-w-0 flex-col items-center gap-1 rounded-2xl border py-2 text-[11.5px] font-semibold',
                tab === t.value ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-1 ring-[var(--accent)]' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)]',
              )}
            >
              <t.icon size={18} aria-hidden />
              {t.short}
            </button>
          ))}
        </div>
      </div>

      {pickingMonth && (
        <Dialog open onClose={() => setPickingMonth(false)} variant="sheet" className="sm:max-w-sm">
          <Dialog.Header>
            <Dialog.Title>Choose a month</Dialog.Title>
            <Dialog.CloseButton onClose={() => setPickingMonth(false)} />
          </Dialog.Header>
          <Dialog.Body className="px-2 py-2">
            {[{ value: 'all', label: 'All months (last 12)' }, ...months].map((m) => (
              <button
                key={m.value}
                type="button"
                aria-pressed={monthKey === m.value}
                onClick={() => {
                  setMonthKey(m.value)
                  setSub('month')
                  setPickingMonth(false)
                }}
                className={cn('flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-[14px] font-medium', monthKey === m.value ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'text-[var(--text-h)] hover:bg-[var(--surface-hover)]')}
              >
                <span className="flex-1">{m.label}</span>
                {monthKey === m.value && <Check size={17} aria-hidden />}
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}

      <div className="mx-auto w-full max-w-4xl space-y-3 px-3 pb-8 pt-3 md:px-6">
        {(tab === 'interactions' || tab === 'activity') && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap" aria-label="Period">
              {chips.map((c) => (
                <button key={c.value} type="button" onClick={() => setSub(c.value)} className={chipClass(sub === c.value)}>
                  {c.label}
                </button>
              ))}
            </div>
            {sub === 'custom' && (
              <div className="space-y-1">
                <div className="grid max-w-sm grid-cols-2 gap-2">
                  {/* Nothing to report for days that haven't happened yet. */}
                  <CalendarField label="From" value={custom.from} max={custom.to && custom.to < today ? custom.to : today} onChange={(from) => setCustom((c) => ({ ...c, from }))} />
                  <CalendarField label="To" value={custom.to} min={custom.from || undefined} max={today} onChange={(to) => setCustom((c) => ({ ...c, to }))} />
                </div>
                {!(custom.from && custom.to && custom.from <= custom.to) && <p className="text-[12px] text-[var(--error)]">Pick a start day on or before the end day.</p>}
              </div>
            )}
          </div>
        )}

        {tab === 'interactions' && <InteractionsTab period={period} periodLabel={periodLabel} onOpenSales={() => setTab('achievements')} staffId={viewing?.id} />}
        {tab === 'achievements' && (
          <>
            {isAll && <p className="text-[12px] text-[var(--text-muted)]">Targets are per month, so this shows {monthName(achievementsKey)}. Pick a month above to see another.</p>}
            <AchievementsTab month={achMonth} year={achYear} monthLabel={monthName(achievementsKey)} staff={viewing} />
          </>
        )}
        {tab === 'whatsapp' && <ChatsTab staffId={viewing?.id} />}
        {tab === 'activity' && <ActivityTab range={range} staffId={viewing?.id} />}
      </div>
    </div>
  )
}
