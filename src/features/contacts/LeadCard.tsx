import type { ReactNode } from 'react'
import { Hand, Layers, Lock } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { LeadWhatsAppButtons } from '@/components/LeadWhatsAppButtons'
import type { CrmLead } from '@/api/crmApi'
import { cn } from '@/lib/utils'
import { Spinner } from '@/components/ui/Spinner'
import { useAssignToMe } from '@/features/calling/useAssignToMe'
import { useAuthStore } from '@/store/useAuthStore'
import { useClaimingStore } from '@/store/useClaimingStore'

interface LeadCardProps {
  lead: CrmLead
  onOpen: () => void
  /** Bulk-select checkbox (Contacts). Omit to hide it. */
  selection?: { checked: boolean; onToggle: () => void }
  /** Another executive's lead: view-only, no actions (Pipeline list for non-admins). */
  locked?: boolean
  /** Shown as the status chip when the lead has no status yet (e.g. "Fresh Inquiry"). */
  statusFallback?: string
  /** Hide pipeline chips, e.g. on a page that is already one pipeline. */
  hidePipelines?: boolean
  /** Drop the status-coloured edge. */
  plain?: boolean
  /** Extra lines under the chips (follow-up due, etc.). */
  children?: ReactNode
}

/**
 * The lead card used on Contacts and a pipeline's Leads list.
 * Two lines: who, with the message buttons beside them → status / pipeline / labels, with the owner at the end.
 * A div, not a <button>: the WhatsApp links inside can't be nested in one.
 */
export function LeadCard({ lead, onOpen, selection, locked = false, statusFallback, hidePipelines = false, plain = false, children }: LeadCardProps) {
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { assignToMe } = useAssignToMe()
  // While its claim runs the lead isn't up to date yet, so it can't be opened.
  const claiming = useClaimingStore((s) => s.ids.includes(lead.id))
  const status = lead.lead_status ?? statusFallback ?? null
  const statusColor = lead.lead_status ? lead.lead_status_color || 'var(--accent)' : 'var(--warning)'
  const pipelines = hidePipelines ? [] : lead.lead_campaigns
  const labels = lead.labels ?? []
  const tag = lead.tag_name && !labels.some((l) => l.name === lead.tag_name) ? lead.tag_name : null

  return (
    <div
      role="button"
      tabIndex={locked ? -1 : 0}
      aria-disabled={locked}
      aria-busy={claiming}
      onClick={() => {
        if (!locked && !claiming) onOpen()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !locked && !claiming) onOpen()
      }}
      className={cn(
        'group relative flex h-full flex-col gap-2 overflow-hidden rounded-2xl bg-[var(--surface)] py-2.5 pl-3.5 pr-3 text-left shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[transform,box-shadow] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none',
        locked
          ? 'cursor-default opacity-75'
          : 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_10px_24px_-12px_rgba(0,0,0,0.18)] motion-reduce:hover:translate-y-0',
        selection?.checked ? 'ring-2 ring-[var(--accent)]' : 'ring-1 ring-[var(--border)]',
        claiming && 'cursor-wait opacity-60',
      )}
    >
      {status && !plain && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: statusColor }} />}
      <div className="flex items-center gap-2.5">
        {selection && (
          <input
            type="checkbox"
            checked={selection.checked}
            onChange={selection.onToggle}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={`Select ${lead.contact_name ?? 'contact'}`}
            className="h-5 w-5 shrink-0 cursor-pointer accent-[var(--accent)]"
          />
        )}
        <Avatar name={lead.contact_name ?? 'Unknown'} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-semibold leading-tight text-[var(--text-h)]">{lead.contact_name ?? 'Unknown'}</p>
          <p className="mt-0.5 font-mono-num text-[12.5px] text-[var(--text-muted)]">{lead.contact_phone ?? '—'}</p>
        </div>
        {!locked && (
          <div className="flex shrink-0 items-center gap-1.5" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
            {!lead.assign_to_staff_id && (
              <button
                type="button"
                onClick={() => assignToMe(lead.id)}
                disabled={claiming}
                aria-label={`Claim ${lead.contact_name ?? 'lead'}`}
                title="Claim"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-white hover:bg-[var(--accent-strong)] disabled:cursor-wait disabled:opacity-60"
              >
                {claiming ? <Spinner size={13} /> : <Hand size={15} />}
              </button>
            )}
            <LeadWhatsAppButtons
              size="sm"
              contactId={lead.contact_id}
              phone={lead.contact_phone}
              countryCode={lead.contact_country_code}
              ownerStaffId={lead.assign_to_staff_id}
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1 text-[11px]">
          {/* Status chip is tinted with the status's own colour; pipeline and labels stay neutral. */}
          {status && (
            <span
              className="inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-0.5 font-semibold text-[var(--text-h)]"
              style={{ background: `color-mix(in srgb, ${statusColor} 16%, transparent)` }}
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: statusColor }} />
              <span className="truncate">{status}</span>
            </span>
          )}
          {pipelines.map((campaign) => (
            <span key={campaign.id} title="Pipeline" className="inline-flex max-w-full items-center gap-1 rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[var(--text)]">
              <Layers size={10} className="shrink-0 text-[var(--text-muted)]" />
              <span className="truncate">{campaign.name}</span>
            </span>
          ))}
          {[...labels.map((l) => ({ id: l.id, name: l.name })), ...(tag ? [{ id: 'tag', name: tag }] : [])].map((l) => (
            <span key={l.id} title="Label" className="inline-flex max-w-full items-center rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[var(--text-muted)]">
              <span className="truncate">#{l.name}</span>
            </span>
          ))}
          {/* Who holds it, or why it can't be opened. */}
          <span className="ml-auto inline-flex min-w-0 items-center gap-1.5 pl-1 text-[11.5px] font-medium text-[var(--text-muted)]">
            {locked && <Lock size={12} className="shrink-0" aria-label="View only: another executive's lead" />}
            {lead.assign_to_staff_id ? (
              <span title={`Assigned to ${lead.assign_staff_name ?? 'staff'}`} className="inline-flex min-w-0 items-center gap-1">
                <Avatar name={lead.assign_staff_name ?? 'Staff'} size={18} />
                <span className="truncate">{lead.assign_to_staff_id === userId ? 'You' : (lead.assign_staff_name?.split(' ')[0] ?? 'Staff')}</span>
              </span>
            ) : (
              <span className="font-semibold text-[var(--warning)]">Unassigned</span>
            )}
          </span>
        </div>
      {children}
    </div>
  )
}
