import type { ReactNode } from 'react'
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { MousePointerClick, PersonStanding } from 'lucide-react'
import { cn } from '@/lib/utils'
import { lookOf } from './blockIcons'
import { REPLY_HANDLE, START_ACTION_HANDLE, type BranchRow, type DiagramNodeData } from './diagramModel'

type VNode = Node<DiagramNodeData>

// The dots where arrows meet a box. They are only drawn so the arrows have somewhere to land: nothing here can be dragged.
const DOT = '!pointer-events-none !h-2.5 !w-2.5 !border-2 !border-[var(--text-muted)] !bg-[var(--surface)]'

function Shell({ width, selected, children }: { width: number; selected?: boolean; children: ReactNode }) {
  // No overflow clipping, so the dots on the edge stay whole.
  return (
    <div style={{ width }} className={cn('cursor-pointer rounded-xl border bg-[var(--surface)] shadow-sm', selected ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]' : 'border-[var(--border)]')}>
      {children}
    </div>
  )
}

/**
 * The "Reply / Next / Buttons…" strip at the foot of a box. Each row carries its own dot on the right edge, so the arrows
 * leave from the right place without measuring anything.
 */
function Footer({ reply, rows }: { reply?: string; rows: BranchRow[] }) {
  return (
    <div className="relative rounded-b-xl border-t border-dashed border-[var(--border)] px-3 py-2 text-[12px]">
      {reply && (
        <div className="relative -ml-3 mb-1 flex h-5 items-center pl-3 text-[var(--text-muted)]">
          <Handle type="target" id={REPLY_HANDLE} position={Position.Left} isConnectable={false} className={DOT} />
          {reply}
        </div>
      )}
      <div className="flex flex-col gap-1">
        {rows.map((row) => (
          <div key={row.handle ?? 'default'} className="relative -mr-3 flex h-5 items-center justify-end pr-3 text-[var(--text-muted)]">
            <span className="truncate">{row.label}</span>
            <Handle type="source" id={row.handle} position={Position.Right} isConnectable={false} className={DOT} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function StartNode({ data, selected }: NodeProps<VNode>) {
  const words = data.keywords ?? []
  return (
    <Shell width={260} selected={selected}>
      <Handle type="target" id={START_ACTION_HANDLE} position={Position.Left} isConnectable={false} className={cn(DOT, '!opacity-0')} />
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
        <PersonStanding size={16} className="text-[var(--accent-strong)]" aria-hidden />
        <span className="text-[13px] font-semibold text-[var(--text-h)]">Start Bot Flow</span>
      </div>
      <div className="space-y-1.5 px-3 py-2.5">
        <p className="text-[11px] text-[var(--text-muted)]">{data.matchText ?? 'Keywords'}</p>
        {words.length === 0 ? (
          <p className="text-[12.5px] text-[var(--text-muted)]">No keywords</p>
        ) : (
          <div className="flex flex-wrap gap-1">
            {words.slice(0, 4).map((k, i) => (
              <span key={`${k}-${i}`} className="max-w-full truncate rounded-full bg-[var(--accent-bg)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--accent-strong)]">
                {k}
              </span>
            ))}
            {words.length > 4 && <span className="text-[11.5px] text-[var(--text-muted)]">+{words.length - 4} more</span>}
          </div>
        )}
      </div>
      <Footer rows={data.rows} />
    </Shell>
  )
}

export function ActionsNode({ data, selected }: NodeProps<VNode>) {
  return (
    <Shell width={260} selected={selected}>
      <div className="flex items-center gap-2 px-3 py-2.5">
        <MousePointerClick size={16} className="text-[var(--accent-strong)]" aria-hidden />
        <span className="text-[13px] font-semibold text-[var(--text-h)]">Actions</span>
      </div>
      <Footer rows={data.rows} />
    </Shell>
  )
}

export function MessageNode({ data, selected }: NodeProps<VNode>) {
  const { icon: Icon, color } = lookOf(data.blockType)
  const branching = Boolean(data.reply)
  return (
    <Shell width={270} selected={selected}>
      {/* A box with one way out has a plain dot on its left; one with several has its "reply" dot in the footer. */}
      {!branching && <Handle type="target" position={Position.Left} isConnectable={false} className={DOT} />}
      <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
        <Icon size={14} style={{ color }} aria-hidden />
        <span className="min-w-0 truncate text-[13px] font-semibold text-[var(--text-h)]">{data.title}</span>
      </div>
      <div className="px-3 py-2.5">
        {data.chips.length > 0 ? (
          <div className="flex flex-col gap-1">
            {data.chips.slice(0, 4).map((c, i) => (
              <span key={`${c}-${i}`} className="truncate rounded-md border border-[var(--border)] px-2 py-1 text-center text-[12px] text-[var(--text)]">
                {c}
              </span>
            ))}
            {data.chips.length > 4 && <span className="text-center text-[11.5px] text-[var(--text-muted)]">+{data.chips.length - 4} more</span>}
          </div>
        ) : data.preview.length > 0 ? (
          <div className="space-y-0.5">
            {data.preview.map((l, i) => (
              <p key={i} className={cn('break-words text-[12.5px]', i === 0 ? 'line-clamp-3 text-[var(--text)]' : 'line-clamp-1 text-[var(--text-muted)]')}>
                {l}
              </p>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-[var(--text-muted)]">Nothing set up yet</p>
        )}
      </div>
      <Footer reply={data.reply} rows={data.rows} />
    </Shell>
  )
}
