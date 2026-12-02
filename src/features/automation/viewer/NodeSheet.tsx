import { X } from 'lucide-react'
import type { NodeDetail } from './flowOutline'

export interface StartInfo {
  keywords: string[]
  matchText: string
  facts: string
  /** What happens to the person straight away. */
  settings: string[]
}

/** The full text of the box that was tapped, sliding up over the diagram. */
export function NodeSheet({ detail, start, onClose }: { detail?: NodeDetail; start?: StartInfo; onClose: () => void }) {
  if (!detail && !start) return null
  return (
    <section role="dialog" aria-label={detail?.title ?? 'Start'} className="absolute inset-x-0 bottom-0 z-10 max-h-[60%] overflow-y-auto rounded-t-2xl bg-[var(--surface)] px-4 pb-5 pt-3 shadow-[0_-4px_20px_rgba(0,0,0,0.12)] ring-1 ring-[var(--border)]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-[15px] font-semibold text-[var(--text-h)]">{detail?.title ?? 'Start Bot Flow'}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
          <X size={18} />
        </button>
      </div>

      {start && (
        <div className="mt-2 space-y-3 text-[13px]">
          <p className="text-[var(--text-muted)]">{start.matchText}</p>
          <div className="flex flex-wrap gap-1.5">
            {start.keywords.length === 0 ? (
              <span className="text-[var(--text-muted)]">No keywords</span>
            ) : (
              start.keywords.map((k, i) => (
                <span key={`${k}-${i}`} className="rounded-full bg-[var(--accent-bg)] px-2.5 py-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
                  {k}
                </span>
              ))
            )}
          </div>
          <p className="text-[12px] text-[var(--text-muted)]">{start.facts}</p>
          {start.settings.length > 0 && (
            <div>
              <p className="mb-1 text-[12.5px] font-semibold text-[var(--text-h)]">Then, straight away</p>
              <ul className="space-y-1.5 text-[13px] text-[var(--text-h)]">
                {start.settings.map((l, i) => (
                  <li key={i} className="break-words">
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {detail && (
        <div className="mt-2 space-y-2">
          {detail.message && <p className="whitespace-pre-line break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text-h)]">{detail.message}</p>}
          {detail.lines.length > 0 && (
            <ul className="space-y-1 text-[12.5px] text-[var(--text-muted)]">
              {detail.lines.map((l, i) => (
                <li key={i} className="break-words">
                  {l}
                </li>
              ))}
            </ul>
          )}
          {!detail.message && detail.lines.length === 0 && <p className="text-[12.5px] text-[var(--text-muted)]">Nothing set up in this step yet.</p>}
        </div>
      )}
    </section>
  )
}
