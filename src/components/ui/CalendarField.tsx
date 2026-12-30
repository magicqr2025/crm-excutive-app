import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { cn } from '@/lib/utils'

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const pad = (n: number) => String(n).padStart(2, '0')
/** The month to open on; today's when nothing is picked yet. */
const monthOf = (value: string) => (value ? new Date(`${value}T00:00:00`) : new Date())
const toDay = (year: number, month: number, date: number) => `${year}-${pad(month + 1)}-${pad(date)}`

/**
 * A date as `YYYY-MM-DD`, picked from our own calendar. The browser's calendar cannot be styled and can open
 * partly off the screen.
 */
export function CalendarField({ label, value, min, max, onChange }: { label: string; value: string; min?: string; max?: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false)
  // The month on show, as its first day.
  const [shown, setShown] = useState(() => monthOf(value))
  const year = shown.getFullYear()
  const month = shown.getMonth()
  // Blank cells before the 1st, with the week starting on Monday.
  const blanks = (new Date(year, month, 1).getDay() + 6) % 7
  const length = new Date(year, month + 1, 0).getDate()
  const close = () => setOpen(false)
  const move = (by: number) => setShown(new Date(year, month + by, 1))
  const arrow = 'flex h-10 w-10 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-30'

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setShown(monthOf(value))
          setOpen(true)
        }}
        className="flex min-h-12 w-full min-w-0 items-center gap-2 rounded-2xl bg-[var(--surface)] px-3 text-left ring-1 ring-[var(--border)]"
      >
        <CalendarDays size={16} aria-hidden className="shrink-0 text-[var(--accent-strong)]" />
        <span className="min-w-0">
          <span className="block text-[10.5px] font-medium text-[var(--text-muted)]">{label}</span>
          <span className="block truncate text-[13px] font-semibold text-[var(--text-h)]">
            {value ? value.split('-').reverse().join('/') : 'Choose date'}
          </span>
        </span>
      </button>
      {open && (
        <Dialog open onClose={close} variant="sheet" className="rounded-t-3xl sm:max-w-xs sm:rounded-3xl">
          <Dialog.Header>
            <Dialog.Title>{label} date</Dialog.Title>
            <Dialog.CloseButton onClose={close} />
          </Dialog.Header>
          <Dialog.Body className="px-3 pb-4 pt-2">
            <div className="flex items-center justify-between">
              <button type="button" aria-label="Previous month" disabled={!!min && toDay(year, month, 1) <= min} onClick={() => move(-1)} className={arrow}>
                <ChevronLeft size={18} aria-hidden />
              </button>
              <span aria-live="polite" className="text-[14px] font-semibold text-[var(--text-h)]">
                {shown.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
              </span>
              <button type="button" aria-label="Next month" disabled={!!max && toDay(year, month, length) >= max} onClick={() => move(1)} className={arrow}>
                <ChevronRight size={18} aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-7 justify-items-center gap-y-1">
              {WEEKDAYS.map((d) => (
                <span key={d} className="py-1 text-[11px] font-medium text-[var(--text-muted)]">
                  {d}
                </span>
              ))}
              {Array.from({ length: blanks }, (_, i) => (
                <span key={`blank-${i}`} />
              ))}
              {Array.from({ length }, (_, i) => {
                const day = toDay(year, month, i + 1)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={day === value}
                    disabled={(!!min && day < min) || (!!max && day > max)}
                    onClick={() => {
                      onChange(day)
                      close()
                    }}
                    className={cn(
                      'h-10 w-10 rounded-full text-[13px] tabular-nums disabled:opacity-30',
                      day === value ? 'bg-[var(--accent)] font-semibold text-white' : 'text-[var(--text-h)] enabled:hover:bg-[var(--surface-hover)]',
                    )}
                  >
                    {i + 1}
                  </button>
                )
              })}
            </div>
          </Dialog.Body>
        </Dialog>
      )}
    </>
  )
}
