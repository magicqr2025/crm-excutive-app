import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { percent } from './broadcastUi'

export interface SendPart {
  label: string
  count: number
  /** What the count is a share of. */
  of: number
  color: string
}

interface SendCardProps {
  to: string
  title: string
  badge: ReactNode
  /** Date and number of people. */
  line: string
  /** One labelled bar each; empty when nothing has been sent yet. */
  parts: SendPart[]
  error?: string
}

/** One campaign or bulk send, with a named and coloured bar for each result. */
export function SendCard({ to, title, badge, line, parts, error }: SendCardProps) {
  return (
    <Link to={to} className="flex h-full flex-col gap-3 rounded-2xl bg-[var(--surface)] p-4 ring-1 ring-[var(--border)] hover:bg-[var(--surface-hover)]">
      <span className="flex items-start justify-between gap-2">
        <span className="min-w-0">
          <span className="block break-words text-[15px] font-semibold text-[var(--text-h)]">{title}</span>
          <span className="block text-[12.5px] text-[var(--text-muted)]">{line}</span>
        </span>
        {badge}
      </span>

      {parts.length > 0 && (
        <span className="block space-y-2.5">
          {parts.map((p) => (
            <span key={p.label} className="block">
              <span className="flex justify-between gap-2 text-[13px] text-[var(--text-h)]">
                <span className="flex items-center gap-1.5 font-semibold">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: p.color }} aria-hidden />
                  {p.label}
                </span>
                <span className="tabular-nums">
                  {p.count.toLocaleString()} · <b>{percent(p.count, p.of)}%</b>
                </span>
              </span>
              <span className="mt-1 block h-2 overflow-hidden rounded-full bg-[var(--surface-hover)]" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${percent(p.count, p.of)}%`, background: p.color }} />
              </span>
            </span>
          ))}
        </span>
      )}

      {error && <span className="line-clamp-2 text-[12px] text-[var(--error)]">{error}</span>}
    </Link>
  )
}
