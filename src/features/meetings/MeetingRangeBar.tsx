import { Input } from '@/components/ui/Input'
import { cn } from '@/lib/utils'
import { RANGE_PRESETS, withBasis, type MeetingRangeValue, type RangeBasis } from './meetingRange'

interface MeetingRangeBarProps {
  value: MeetingRangeValue
  onChange: (next: MeetingRangeValue) => void
  /** Shows the choice of which date the range is about (meeting date or created on). */
  showBasis?: boolean
}

const BASES: { value: RangeBasis; label: string }[] = [
  { value: 'meeting', label: 'Meeting date' },
  { value: 'created', label: 'Created on' },
]

// The page-wide date range, sized for a phone: a swiping row of chips, from/to fields for Custom and,
// when asked for, which date it applies to.
export function MeetingRangeBar({ value, onChange, showBasis = false }: MeetingRangeBarProps) {
  return (
    <div className="space-y-2">
      {showBasis && (
      <div className="flex items-center gap-2">
        <span className="text-[12px] font-medium text-[var(--text-muted)]">Based on</span>
        <div role="tablist" aria-label="Which date the range applies to" className="flex rounded-lg bg-[var(--surface-hover)] p-0.5">
          {BASES.map((b) => (
            <button
              key={b.value}
              type="button"
              role="tab"
              aria-selected={value.basis === b.value}
              onClick={() => value.basis !== b.value && onChange(withBasis(value, b.value))}
              className={cn(
                'rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors',
                value.basis === b.value ? 'bg-[var(--surface)] text-[var(--accent-strong)] shadow-sm' : 'text-[var(--text-muted)] hover:text-[var(--text-h)]',
              )}
            >
              {b.label}
            </button>
          ))}
        </div>
      </div>
      )}

      <div className="scroll-x-quiet flex items-center gap-1.5" role="tablist" aria-label="Date range">
        {RANGE_PRESETS[value.basis].map((p) => (
          <button
            key={p.value}
            type="button"
            role="tab"
            aria-selected={value.preset === p.value}
            onClick={() => onChange({ ...value, preset: p.value })}
            className={cn(
              'h-8 shrink-0 whitespace-nowrap rounded-full border px-3 text-[12.5px] font-semibold transition-colors',
              value.preset === p.value
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
            )}
          >
            {p.label}
          </button>
        ))}
      </div>

      {value.preset === 'custom' && (
        <div className="flex items-center gap-2">
          <Input
            type="date"
            aria-label="From"
            value={value.from}
            max={value.to || undefined}
            onChange={(e) => onChange({ ...value, from: e.target.value })}
            className="min-w-0 flex-1"
          />
          <span className="text-[12.5px] text-[var(--text-muted)]">to</span>
          <Input
            type="date"
            aria-label="To"
            value={value.to}
            min={value.from || undefined}
            onChange={(e) => onChange({ ...value, to: e.target.value })}
            className="min-w-0 flex-1"
          />
        </div>
      )}
    </div>
  )
}
