import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

interface ChoiceFieldProps {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  disabled?: boolean
  /** Shown while nothing is chosen. */
  placeholder?: string
}

/**
 * A dropdown drawn by the app. The list opens in place, pushing the rest down, so it keeps the app's look and can
 * never run off the screen the way the phone's own list can.
 */
export function ChoiceField({ label, value, options, onChange, disabled, placeholder = 'Choose…' }: ChoiceFieldProps) {
  const [open, setOpen] = useState(false)
  const current = options.find((o) => o.value === value)

  return (
    <div>
      <span className="mb-1 block text-[11.5px] font-medium text-[var(--text-muted)]">{label}</span>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${current?.label ?? ''}`}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-11 w-full items-center gap-2 rounded-2xl border bg-[var(--surface)] px-3.5 text-left text-[14px] font-semibold text-[var(--text-h)] disabled:opacity-60',
          open ? 'border-[var(--accent)] ring-2 ring-[var(--accent-bg)]' : 'border-[var(--border)]',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current?.label ?? placeholder}</span>
        <ChevronDown size={17} aria-hidden className={cn('shrink-0 text-[var(--text-muted)] transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul className="mt-1.5 max-h-56 overflow-y-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-sm)]">
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                aria-pressed={o.value === value}
                onClick={() => {
                  setOpen(false)
                  if (o.value !== value) onChange(o.value)
                }}
                className={cn('flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-left text-[13.5px] font-medium', o.value === value ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'text-[var(--text-h)] hover:bg-[var(--surface-hover)]')}
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.value === value && <Check size={16} aria-hidden className="shrink-0" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
