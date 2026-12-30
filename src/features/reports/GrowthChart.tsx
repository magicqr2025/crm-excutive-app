import { useState } from 'react'
import type { GrowthPoint } from '@/api/reportsApi'
import { cn } from '@/lib/utils'

const shortDate = (day: string) => new Date(`${day}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const count = (n: number) => n.toLocaleString('en-IN')

interface Bar {
  from: string
  to: string
  gained: number
  dropped: number
  total: number
}

/** One bar a day, or one a week when there are too many days to tap. Weeks count back from the latest day. */
function barsFor(points: GrowthPoint[]): Bar[] {
  const size = points.length > 31 ? 7 : 1
  const bars: Bar[] = []
  for (let end = points.length; end > 0; end -= size) {
    const days = points.slice(Math.max(0, end - size), end)
    bars.unshift({
      from: days[0].date,
      to: days[days.length - 1].date,
      gained: days.reduce((sum, d) => sum + d.gained, 0),
      dropped: days.reduce((sum, d) => sum + d.dropped, 0),
      total: days[days.length - 1].total,
    })
  }
  return bars
}

const dates = (bar: Bar) => (bar.from === bar.to ? shortDate(bar.from) : `${shortDate(bar.from)} – ${shortDate(bar.to)}`)

/** New contacts as plain bars. Tap or hover a bar to read it. */
export function GrowthChart({ points }: { points: GrowthPoint[] }) {
  const [active, setActive] = useState<number | null>(null)
  const bars = barsFor(points)
  const max = Math.max(...bars.map((b) => b.gained), 1)
  const bar = active === null ? null : bars[active]
  // Only a week of bars has room for a number on each.
  const labelled = bars.length <= 7

  return (
    <figure className="m-0">
      <figcaption aria-live="polite" className="flex min-h-9 flex-col justify-center">
        <span className="text-[13px] font-semibold text-[var(--text-h)]">
          {bar ? `${dates(bar)}: ${count(bar.gained)} new` : `New contacts per ${points.length > 31 ? 'week' : 'day'}`}
        </span>
        <span className="text-[11.5px] text-[var(--text-muted)]">{bar ? `${count(bar.dropped)} dropped · ${count(bar.total)} total` : 'Tap a bar to see its numbers'}</span>
      </figcaption>
      <div className={cn('mt-2 flex h-36 items-stretch border-b border-[var(--border)]', labelled ? 'gap-2' : 'gap-0.5')}>
        {bars.map((b, i) => (
          <button
            key={b.from}
            type="button"
            aria-label={`${dates(b)}: ${b.gained} new, ${b.dropped} dropped, ${b.total} total`}
            aria-pressed={active === i}
            onClick={() => setActive(i)}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)}
            onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}
            className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1 focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {labelled && <span className="font-mono-num text-[11px] font-semibold text-[var(--text-h)]">{count(b.gained)}</span>}
            {/* A day with nothing still shows a small mark, so it does not look missing. */}
            <span
              aria-hidden
              className={cn('w-full max-w-7 rounded-t', b.gained ? 'bg-[var(--accent)]' : 'bg-[var(--border)]', active !== null && active !== i && 'opacity-40')}
              style={{ height: b.gained ? `max(4px, ${(b.gained / max) * (labelled ? 82 : 100)}%)` : 3 }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-1.5 flex justify-between text-[11px] text-[var(--text-muted)]">
        <span>{shortDate(points[0].date)}</span>
        <span>{shortDate(points[points.length - 1].date)}</span>
      </div>
    </figure>
  )
}
