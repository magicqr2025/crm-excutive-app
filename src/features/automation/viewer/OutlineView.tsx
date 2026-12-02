import { CornerDownRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { OutlineBranch, OutlineNode, OutlineStep } from './flowOutline'

// Past this depth a branch stops indenting, so a deep flow still fits a phone.
const MAX_INDENT = 4

/** The steps of a flow, top to bottom. Read-only. */
export function OutlineView({ nodes, depth = 0 }: { nodes: OutlineNode[]; depth?: number }) {
  return (
    <ol className="space-y-2">
      {nodes.map((n, i) => (
        <li key={n.kind === 'step' ? n.nodeId : `goto-${i}`}>{n.kind === 'goto' ? <Goto number={n.number} title={n.title} /> : <Step step={n} depth={depth} />}</li>
      ))}
    </ol>
  )
}

function Goto({ number, title }: { number: number; title: string }) {
  return (
    <p className="flex items-center gap-2 rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">
      <CornerDownRight size={14} className="shrink-0" aria-hidden />
      {number > 0 ? `Carries on at step ${number} (${title})` : 'Goes back to the start'}
    </p>
  )
}

export function Step({ step, depth }: { step: OutlineStep; depth: number }) {
  return (
    <div className="space-y-2">
      <div className="rounded-2xl bg-[var(--surface)] p-3 ring-1 ring-[var(--border)]">
        <div className="flex items-center gap-2.5">
          {step.number > 0 && <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-[12px] font-semibold tabular-nums text-white">{step.number}</span>}
          <p className="min-w-0 break-words text-[14px] font-semibold text-[var(--text-h)]">{step.title}</p>
        </div>
        {step.message && <p className="mt-2 whitespace-pre-line break-words rounded-xl bg-[var(--surface-hover)] px-3 py-2 text-[13px] text-[var(--text-h)]">{step.message}</p>}
        {step.lines.length > 0 && (
          <ul className="mt-2 space-y-1 text-[12.5px] text-[var(--text-muted)]">
            {step.lines.map((l, i) => (
              <li key={i} className="break-words">
                {l}
              </li>
            ))}
          </ul>
        )}
      </div>
      {step.branches.map((b, i) => (
        <Branch key={i} branch={b} depth={depth + 1} />
      ))}
    </div>
  )
}

function Branch({ branch, depth }: { branch: OutlineBranch; depth: number }) {
  return (
    <div className={cn('space-y-2', depth <= MAX_INDENT ? 'ml-3 border-l-2 border-[var(--accent-border)] pl-3' : 'border-l-2 border-[var(--accent-border)] pl-2')}>
      {branch.label && <p className="break-words text-[12.5px] font-semibold text-[var(--accent-strong)]">{branch.label}</p>}
      {branch.nodes.length > 0 ? <OutlineView nodes={branch.nodes} depth={depth} /> : <p className="text-[12.5px] text-[var(--text-muted)]">Nothing more happens.</p>}
    </div>
  )
}
