import { Plus, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { WEEKDAYS, type Range } from './availabilityForm'

const TIME_CLASS = 'h-11 w-0 min-w-0 flex-1 text-center'

export function TimeRange({ value, onChange, label }: { value: Range; onChange: (next: Range) => void; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5">
      <Input type="time" value={value.start} onChange={(e) => onChange({ ...value, start: e.target.value })} aria-label={`${label} from`} className={TIME_CLASS} />
      <span aria-hidden className="text-[var(--text-muted)]">
        –
      </span>
      <Input type="time" value={value.end} onChange={(e) => onChange({ ...value, end: e.target.value })} aria-label={`${label} to`} className={TIME_CLASS} />
    </div>
  )
}

/** The week, a day per row, each with any number of time slots. */
export function WeeklyHours({ value, onChange }: { value: Record<number, Range[]>; onChange: (next: Record<number, Range[]>) => void }) {
  const setDay = (day: number, ranges: Range[]) => onChange({ ...value, [day]: ranges })
  return (
    <div className="space-y-2">
      {WEEKDAYS.map((day) => {
        const ranges = value[day.value] ?? []
        return (
          <div key={day.value} className="rounded-xl px-3 py-1.5 ring-1 ring-[var(--border)]">
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={ranges.length > 0} onChange={(e) => setDay(day.value, e.target.checked ? [{ start: '09:00', end: '17:00' }] : [])} className="h-5 w-5 accent-[var(--accent)]" />
              <span className="flex-1 text-[14px] font-medium text-[var(--text-h)]">{day.long}</span>
              {ranges.length === 0 && <span className="text-[12.5px] text-[var(--text-muted)]">Unavailable</span>}
            </label>
            {ranges.length > 0 && (
              <div className="space-y-2 pb-1.5">
                {ranges.map((range, i) => (
                  <div key={i} className="flex items-center gap-1">
                    <TimeRange value={range} label={`${day.long} slot ${i + 1}`} onChange={(next) => setDay(day.value, ranges.map((r, j) => (j === i ? next : r)))} />
                    <Button type="button" variant="ghost" className="h-11 w-9 shrink-0 justify-center p-0" onClick={() => setDay(day.value, ranges.filter((_, j) => j !== i))} aria-label={`Remove ${day.long} slot ${i + 1}`}>
                      <X size={15} />
                    </Button>
                  </div>
                ))}
                <button type="button" onClick={() => setDay(day.value, [...ranges, { start: '', end: '' }])} className="flex h-9 items-center gap-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
                  <Plus size={13} /> Add hours
                </button>
              </div>
            )}
          </div>
        )
      })}
      <p className="text-[12px] text-[var(--text-muted)]">An end time of 00:00 means midnight at the end of the day.</p>
    </div>
  )
}
