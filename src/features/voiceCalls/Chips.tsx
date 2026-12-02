import { cn } from '@/lib/utils'

/** A row of tap-to-choose pills that scrolls sideways on a phone. */
export function Chips<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
      {options.map((o) => {
        const on = o.value === value
        return (
          <button
            key={String(o.value)}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-10 shrink-0 rounded-full px-4 text-[13px] font-medium',
              on ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface)] text-[var(--text-h)] ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]',
            )}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}
