import { useEffect, useRef } from 'react'
import { Activity, BellRing, Bot, CalendarClock, Flag, Handshake, IndianRupee, LayoutGrid, ListChecks, PhoneCall, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LEAD_TAB_LABEL as LABEL, type LeadTab } from './leadConstants'

const ICON: Record<LeadTab, LucideIcon> = {
  overview: LayoutGrid,
  timeline: Activity,
  calls: PhoneCall,
  followup: BellRing,
  meeting: CalendarClock,
  flags: Flag,
  tasks: ListChecks,
  deal: Handshake,
  payment: IndianRupee,
  automations: Zap,
  'ai-calls': Bot,
}

/** Section buttons with an icon and a count. Swipes sideways; sticks under the header while scrolling. */
export function LeadTabBar({
  tabs,
  value,
  onChange,
  counts,
  alerts,
}: {
  tabs: LeadTab[]
  value: LeadTab
  onChange: (tab: LeadTab) => void
  counts: Partial<Record<LeadTab, number>>
  /** A red pill after the tab name, e.g. "₹5,000 due" on Payment. */
  alerts?: Partial<Record<LeadTab, string>>
}) {
  // Keep the chosen button in view, e.g. when a card above opens a section that is off screen.
  const activeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [value])

  return (
    <div className="sticky top-0 z-10 -mx-3 bg-[var(--bg)]/95 px-3 py-1.5 backdrop-blur sm:-mx-5 sm:px-5 lg:mx-0 lg:px-0">
      <div role="tablist" aria-label="Lead sections" className="scroll-x-quiet flex gap-2">
        {tabs.map((tab) => {
          const active = tab === value
          const count = counts[tab]
          const Icon = ICON[tab]
          return (
            <button
              key={tab}
              ref={active ? activeRef : undefined}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(tab)}
              className={cn(
                'flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold transition-colors',
                active ? 'border-[var(--accent)] bg-[var(--accent)] text-white' : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
              )}
            >
              <Icon size={15} />
              {LABEL[tab]}
              {count !== undefined && count > 0 && (
                <span
                  className={cn(
                    'font-mono-num rounded-full px-1.5 text-[11px] leading-[18px]',
                    active ? 'bg-white/25 text-white' : 'bg-[var(--surface-hover)] text-[var(--text-muted)]',
                  )}
                >
                  {count}
                </span>
              )}
              {alerts?.[tab] && (
                <span className="font-mono-num rounded-full bg-[var(--error-bg)] px-1.5 text-[11px] font-semibold leading-[18px] text-[var(--error)]">{alerts[tab]}</span>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
