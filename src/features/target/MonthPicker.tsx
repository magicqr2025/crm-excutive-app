import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

const MONTHS = Array.from({ length: 12 }, (_, i) => new Date(2000, i, 1).toLocaleDateString(undefined, { month: 'long' }))

const ARROW = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]'

/**
 * A month and year, chosen from the app's own panel (the browser's drop-down can't be styled and opens off
 * place on small screens). The arrows beside it move one month at a time.
 */
export function MonthPicker({ month, year, onChange }: { month: number; year: number; onChange: (month: number, year: number) => void }) {
  const [open, setOpen] = useState(false)
  // The year being browsed in the panel; nothing changes until a month is tapped.
  const [shownYear, setShownYear] = useState(year)
  const now = new Date()

  function step(by: number) {
    const d = new Date(year, month - 1 + by, 1)
    onChange(d.getMonth() + 1, d.getFullYear())
    setOpen(false)
  }

  function toggle() {
    setShownYear(year)
    setOpen((v) => !v)
  }

  return (
    <div className="relative flex items-center gap-1.5" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      <button type="button" onClick={() => step(-1)} aria-label="Previous month" className={ARROW}>
        <ChevronLeft size={18} />
      </button>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[14px] font-semibold text-[var(--text-h)]"
      >
        {MONTHS[month - 1]} {year}
        <ChevronDown size={16} className={cn('transition-transform', open && 'rotate-180')} />
      </button>
      <button type="button" onClick={() => step(1)} aria-label="Next month" className={ARROW}>
        <ChevronRight size={18} />
      </button>

      {open && (
        <>
          {/* A tap anywhere else closes the panel. */}
          <div aria-hidden className="fixed inset-0 z-20" onClick={() => setOpen(false)} />
          <div role="dialog" aria-label="Choose a month" className="absolute inset-x-0 top-full z-30 mt-1.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-md)]">
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => setShownYear((y) => y - 1)} aria-label="Previous year" className={ARROW}>
                <ChevronLeft size={16} />
              </button>
              <p className="font-mono-num text-[15px] font-bold text-[var(--text-h)]">{shownYear}</p>
              <button type="button" onClick={() => setShownYear((y) => y + 1)} aria-label="Next year" className={ARROW}>
                <ChevronRight size={16} />
              </button>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {MONTHS.map((name, i) => {
                const chosen = shownYear === year && i + 1 === month
                const current = shownYear === now.getFullYear() && i === now.getMonth()
                return (
                  <button
                    key={name}
                    type="button"
                    aria-pressed={chosen}
                    onClick={() => {
                      onChange(i + 1, shownYear)
                      setOpen(false)
                    }}
                    className={cn(
                      'h-10 rounded-xl border text-[13px] font-semibold',
                      chosen
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                        : current
                          ? 'border-[var(--accent-border)] bg-[var(--accent-bg)] text-[var(--accent-strong)]'
                          : 'border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]',
                    )}
                  >
                    {name.slice(0, 3)}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
