import { useState } from 'react'
import { ArrowLeft, CalendarDays, Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { CalendarField } from '@/components/ui/CalendarField'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'
import { FOLLOWUP_DATE_PRESETS, NO_DATE_RANGE, presetRange, type FollowupDateRange } from './followupDateFilter'

/** The due-date filter, full screen on a phone. Nothing changes until Apply. */
export function FollowupFilterDialog({ value, onApply, onClose }: { value: FollowupDateRange; onApply: (range: FollowupDateRange) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(value)

  return (
    <Dialog open onClose={onClose}>
      <Dialog.Header className="justify-start gap-3 px-3 py-3">
        <button type="button" onClick={onClose} aria-label="Back" className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-h)] ring-1 ring-[var(--border)]">
          <ArrowLeft size={17} />
        </button>
        <Dialog.Title className="flex-1">Filter follow-ups</Dialog.Title>
        <button type="button" onClick={() => setDraft(NO_DATE_RANGE)} disabled={!draft.preset} className="px-2 text-[13px] font-semibold text-[var(--accent-strong)] disabled:opacity-40">
          Clear
        </button>
      </Dialog.Header>
      <Dialog.Body className="space-y-3 px-4">
        <p className="flex items-center gap-2 text-[14px] font-semibold text-[var(--text-h)]">
          <CalendarDays size={16} aria-hidden /> Follow-up date
        </p>
        <div className="grid grid-cols-2 gap-2">
          {FOLLOWUP_DATE_PRESETS.map((p) => {
            const on = draft.preset === p.value
            return (
              <button
                key={p.value}
                type="button"
                aria-pressed={on}
                // Tapping the chosen one again takes it off.
                onClick={() => setDraft((cur) => (cur.preset === p.value ? NO_DATE_RANGE : presetRange(p.value, cur)))}
                className={cn('flex h-12 items-center justify-center gap-1.5 rounded-2xl text-[13.5px] font-semibold', on ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-h)] ring-1 ring-[var(--border)]')}
              >
                {on && <Check size={15} aria-hidden />}
                {p.label}
              </button>
            )
          })}
        </div>
        {draft.preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <CalendarField label="From" value={draft.from} max={draft.to || undefined} onChange={(from) => setDraft((cur) => ({ ...cur, from }))} />
            <CalendarField label="To" value={draft.to} min={draft.from || undefined} onChange={(to) => setDraft((cur) => ({ ...cur, to }))} />
          </div>
        )}
      </Dialog.Body>
      <Dialog.Footer className="px-4 py-3">
        <Button
          className="h-11 w-full justify-center rounded-full"
          onClick={() => {
            onApply(draft)
            onClose()
          }}
        >
          Apply
        </Button>
      </Dialog.Footer>
    </Dialog>
  )
}
