import type { LucideIcon } from 'lucide-react'

interface ActionTileProps {
  icon: LucideIcon
  label: string
  color: string
  onClick: () => void
  disabled?: boolean
  title?: string
}

/** A shortcut at the top of the Pipelines page: a coloured icon with its name beside it. */
export function ActionTile({ icon: Icon, label, color, onClick, disabled, title }: ActionTileProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex min-h-14 min-w-0 items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-2 text-left shadow-[var(--shadow-sm)] hover:bg-[var(--surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] disabled:opacity-45"
    >
      <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: color }}>
        <Icon size={20} />
      </span>
      <span className="min-w-0 text-[14px] font-semibold leading-snug text-[var(--text-h)]">{label}</span>
    </button>
  )
}
