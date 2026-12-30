import { useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Input } from '@/components/ui/Input'
import { COUNTRY_CODES } from '@/data/countryCodes'
import { cn } from '@/lib/utils'

// One row per name: the Business Admin service keeps the country as its plain name.
const COUNTRIES = [...new Map(COUNTRY_CODES.map((c) => [c.name, c])).values()].sort((a, b) => a.name.localeCompare(b.name))

/** A country picker with a search box, in its own sheet so the long list never runs off the screen. */
export function CountryField({ value, onChange }: { value: string; onChange: (country: string) => void }) {
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const q = term.trim().toLowerCase().replace(/^\+/, '')
  const found = q ? COUNTRIES.filter((c) => c.name.toLowerCase().includes(q) || String(c.code).startsWith(q)) : COUNTRIES
  const close = () => {
    setOpen(false)
    setTerm('')
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[13px] font-medium text-[var(--text-h)]">Country</span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex h-11 w-full items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 text-left text-sm"
      >
        <span className={cn('flex-1 truncate', value ? 'text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>{value || 'Select country'}</span>
        <ChevronDown size={16} aria-hidden className="shrink-0 text-[var(--text-muted)]" />
      </button>
      {open && (
        <Dialog open variant="sheet" onClose={close}>
          <Dialog.Header>
            <Dialog.Title>Country</Dialog.Title>
            <Dialog.CloseButton onClose={close} />
          </Dialog.Header>
          <Dialog.Body>
            <div className="relative">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
              <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search country or code" aria-label="Search country" className="h-11 rounded-xl pl-10" />
            </div>
            <ul className="mt-2 h-[45vh] overflow-y-auto">
              {found.map((c) => (
                <li key={c.name}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(c.name)
                      close()
                    }}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-[13.5px] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
                  >
                    <span className="flex-1">{c.name}</span>
                    <span className="font-mono-num text-[12px] text-[var(--text-muted)]">+{c.code}</span>
                    <Check size={15} aria-hidden className={cn('text-[var(--accent-strong)]', c.name !== value && 'invisible')} />
                  </button>
                </li>
              ))}
              {found.length === 0 && <li className="py-8 text-center text-[13px] text-[var(--text-muted)]">No country found.</li>}
            </ul>
          </Dialog.Body>
        </Dialog>
      )}
    </div>
  )
}
