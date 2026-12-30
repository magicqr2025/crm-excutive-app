import { useState } from 'react'
import { Check, Filter, Plus, Search } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { cn } from '@/lib/utils'

interface ListToolbarProps {
  search: string
  onSearch: (search: string) => void
  placeholder: string
  filter?: { value: string; onChange: (value: string) => void; options: { value: string; label: string; count: number }[] }
  /** Left out when a campaign can't be started on this channel. */
  onNew?: () => void
  newLabel: string
  summary: string
}

/** One row over a channel's list: search, the status filter and New. */
export function ListToolbar({ search, onSearch, placeholder, filter, onNew, newLabel, summary }: ListToolbarProps) {
  const [open, setOpen] = useState(false)
  const chosen = filter?.options.find((o) => o.value === filter.value && o.value)

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
          <Input value={search} onChange={(e) => onSearch(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="h-11 rounded-full pl-10" />
        </div>
        {filter && (
          <button type="button" onClick={() => setOpen(true)} aria-label="Filter by status" className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full ring-1', chosen ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)] ring-[var(--accent-border)]' : 'bg-[var(--surface)] text-[var(--text-h)] ring-[var(--border)]')}>
            <Filter size={17} />
          </button>
        )}
        {onNew && (
          <button type="button" onClick={onNew} aria-label={newLabel} title={newLabel} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white shadow-sm">
            <Plus size={19} />
          </button>
        )}
      </div>
      <p className="px-1 text-[12px] text-[var(--text-muted)]">
        {summary}
        {chosen && (
          <button type="button" onClick={() => filter?.onChange('')} className="ml-2 font-semibold text-[var(--accent-strong)]">
            {chosen.label} ✕
          </button>
        )}
      </p>
      {open && filter && (
        <Dialog open onClose={() => setOpen(false)}>
          <Dialog.Header>
            <Dialog.Title>Show campaigns</Dialog.Title>
            <Dialog.CloseButton onClose={() => setOpen(false)} />
          </Dialog.Header>
          <Dialog.Body className="space-y-1">
            {filter.options.map((o) => (
              <button
                key={o.value || 'all'}
                type="button"
                aria-pressed={filter.value === o.value}
                onClick={() => {
                  filter.onChange(o.value)
                  setOpen(false)
                }}
                className={cn('flex min-h-12 w-full items-center gap-2 rounded-2xl px-3.5 text-left text-[14px] font-medium text-[var(--text-h)]', filter.value === o.value ? 'bg-[var(--accent-bg)]' : 'hover:bg-[var(--surface-hover)]')}
              >
                <span className="flex-1">{o.label}</span>
                {filter.value === o.value && <Check size={16} className="text-[var(--accent-strong)]" />}
                <span className="font-mono-num text-[13px] text-[var(--text-muted)]">{o.count}</span>
              </button>
            ))}
          </Dialog.Body>
        </Dialog>
      )}
    </div>
  )
}
