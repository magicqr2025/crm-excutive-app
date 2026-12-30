import { useState } from 'react'
import { Download, Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { CheckedRow } from '@/lib/checkRows'

const PAGE = 20

/** How many numbers in a file are wrong, with the list behind View and a file of them to correct. */
export function WrongNumbers({ rows, onDownload }: { rows: CheckedRow[]; onDownload: () => void }) {
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState(PAGE)
  if (rows.length === 0) return null

  return (
    <div className="space-y-2 rounded-2xl border border-[var(--error)] bg-[var(--surface)] p-3">
      <p className="text-[13px] font-semibold text-[var(--error)]">
        {rows.length.toLocaleString()} wrong number{rows.length === 1 ? '' : 's'} (left out)
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? <EyeOff size={14} /> : <Eye size={14} />} {open ? 'Hide' : 'View'}
        </Button>
        <Button size="sm" variant="secondary" onClick={onDownload}>
          <Download size={14} /> Download wrong numbers
        </Button>
      </div>
      {open && (
        <>
          <ul className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
            {rows.slice(0, shown).map((r, i) => (
              <li key={i} className="px-3 py-2 text-[12.5px]">
                <span className="flex justify-between gap-3 text-[var(--text-h)]">
                  <span className="min-w-0 truncate">{r.name}</span>
                  <span className="shrink-0 font-mono-num">
                    +{r.countryCode} {r.phone}
                  </span>
                </span>
                <span className="block text-[var(--error)]">{r.message}</span>
              </li>
            ))}
          </ul>
          {rows.length > shown && (
            <button type="button" onClick={() => setShown((n) => n + PAGE)} className="h-10 w-full text-[12.5px] font-semibold text-[var(--accent-strong)]">
              Show more ({(rows.length - shown).toLocaleString()} left)
            </button>
          )}
        </>
      )}
    </div>
  )
}
