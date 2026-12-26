import { BellRing, CalendarClock, Handshake, IndianRupee, Link2, ListChecks, Megaphone, Package, Pencil, Tag, Users, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { KIND_COLOR, type LeadFormKind } from './leadConstants'
import type { LeadField } from '@/features/followups/LeadUpdatePanel'

// Same chips, order and names as orm-whatsapp's Quick add.
const QUICK: { kind: LeadFormKind; label: string; icon: LucideIcon }[] = [
  { kind: 'task', label: 'Task', icon: ListChecks },
  { kind: 'followup', label: 'Follow-up', icon: BellRing },
  { kind: 'meeting', label: 'Meeting', icon: CalendarClock },
  { kind: 'deal', label: 'Deal', icon: Handshake },
  { kind: 'payment', label: 'Payment', icon: IndianRupee },
  { kind: 'paylink', label: 'Pay link', icon: Link2 },
]

function Dot({ color, icon: Icon, size = 26 }: { color: string; icon: LucideIcon; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
    >
      <Icon size={size * 0.52} />
    </span>
  )
}

/** "+ Add" tiles: one tap opens that form for this client. All are in view; a tile is left out when the role can't use it. */
export function QuickAddRow({ onAdd, hidden = [] }: { onAdd: (kind: LeadFormKind) => void; hidden?: LeadFormKind[] }) {
  return (
    <div className="flex rounded-xl border border-[var(--border)] bg-[var(--surface)] px-1 py-2 shadow-[var(--shadow-sm)]">
      {QUICK.filter((q) => !hidden.includes(q.kind)).map(({ kind, label, icon }) => (
        <button
          key={kind}
          type="button"
          onClick={() => onAdd(kind)}
          aria-label={`Add ${label}`}
          className="flex min-w-0 flex-1 flex-col items-center gap-1 text-center text-[10.5px] font-medium leading-tight text-[var(--text-h)]"
        >
          <Dot color={KIND_COLOR[kind]} icon={icon} size={36} />
          {label}
        </button>
      ))}
    </div>
  )
}

interface InfoTile {
  key: LeadField
  icon: LucideIcon
  color: string
  label: string
  names: string[]
  /** This person may change it. */
  editable: boolean
}

/**
 * Pipelines, labels, groups and products in a 2 × 2 grid: an icon says which is which. One the person may
 * change has its own pencil. Stage and status are on the card at the top of the page.
 */
export function LeadInfoTiles({
  pipelines,
  labels,
  groups,
  products,
  onEdit,
  canEditPipelines,
  canEditProducts,
}: {
  pipelines: string[]
  labels: string[]
  groups: string[]
  products: string[]
  onEdit?: (field: LeadField) => void
  canEditPipelines: boolean
  canEditProducts: boolean
}) {
  const tiles: InfoTile[] = [
    { key: 'pipelines', icon: Megaphone, color: '#c97a1a', label: 'Pipeline', names: pipelines, editable: canEditPipelines },
    { key: 'labels', icon: Tag, color: '#db2777', label: 'Label', names: labels, editable: true },
    { key: 'groups', icon: Users, color: '#4f46e5', label: 'Group', names: groups, editable: true },
    { key: 'products', icon: Package, color: '#0d9488', label: 'Product', names: products, editable: canEditProducts },
  ]
  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      {tiles.map((t) => {
        const canEdit = t.editable && Boolean(onEdit)
        const more = t.names.length - 1
        return (
          <button
            key={t.key}
            type="button"
            disabled={!canEdit}
            onClick={() => onEdit?.(t.key)}
            title={t.names.join(', ') || `No ${t.label.toLowerCase()}`}
            aria-label={`${t.label}: ${t.names.join(', ') || 'none'}${canEdit ? '. Edit' : ''}`}
            className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 text-left shadow-[var(--shadow-sm)]"
          >
            <Dot color={t.color} icon={t.icon} size={30} />
            <span className="min-w-0 flex-1">
              <span className="block text-[10.5px] leading-tight text-[var(--text-muted)]">{t.label}</span>
              <span className={cn('block truncate text-[12.5px] leading-tight', t.names.length ? 'font-semibold text-[var(--text-h)]' : 'text-[var(--text-muted)]')}>
                {t.names[0] ?? 'None'}
              </span>
            </span>
            {more > 0 && <span className="shrink-0 rounded-full bg-[var(--surface-hover)] px-1.5 text-[11px] font-semibold text-[var(--text-muted)]">+{more}</span>}
            {canEdit && <Pencil size={12} className="shrink-0 text-[var(--text-muted)]" />}
          </button>
        )
      })}
    </div>
  )
}
