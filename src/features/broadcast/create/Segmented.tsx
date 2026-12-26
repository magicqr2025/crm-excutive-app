import { cn } from '@/lib/utils'

/** A two-way switch shown as one rounded bar. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col rounded-full bg-[var(--surface-hover)] p-1" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('min-h-10 rounded-full px-2 text-[13px] font-semibold', value === o.value ? 'bg-[var(--accent)] text-white shadow-sm' : 'text-[var(--text-h)]')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
