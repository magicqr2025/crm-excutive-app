import { BellOff, Hand, CalendarPlus, Copy, Flag, Mail, Pencil, Phone, PhoneForwarded, Plus, Trash2, UserRound, Info, X, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Spinner } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { copyText } from '@/lib/share'
import { LeadWhatsAppButtons } from '@/components/LeadWhatsAppButtons'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/useAuthStore'
import { formatDate } from '@/lib/dateFormat'

interface LeadHeroProps {
  contactId: string
  name: string
  phone: string | null
  countryCode?: string | null
  email?: string | null
  /** When the lead was added (ISO). */
  addedAt?: string | null
  /** The contact's second number, when one was saved. */
  altPhone?: string | null
  /** Opens the contact's details to edit; omitted when this person may not. */
  onEdit?: () => void
  /** Opens "Delete contact" (move to Trash); omitted unless this person is an admin. */
  onDelete?: () => void
  /** Opens "Send flag"; omitted when this person may not, or nobody has the lead yet. */
  onSendFlag?: () => void
  /** Opens the alternative number; omitted when this person may not add or change it. */
  onAltNumber?: () => void
  /** The client unsubscribed from WhatsApp messages. */
  unsubscribed?: boolean
  /** Stage and status, e.g. "Opportunity" + "Meeting Schedule". */
  stage?: string | null
  status?: string | null
  statusColor?: string | null
  /** Opens "Stage & status" to change it. */
  onEditStatus?: () => void
  ownerName?: string | null
  /** For the Inbox button: the owner (and any admin) gets it. */
  ownerStaffId?: string | null
  unassigned: boolean
  onAssignToMe?: () => void
  onCall?: () => void
  isClaiming: boolean
  /** Extra badges (follow-up due, meeting pending…). */
  children?: React.ReactNode
}

/** Who the client is, what can be done with them, and their details. */
export function LeadHero({
  contactId,
  name,
  phone,
  countryCode,
  email,
  addedAt,
  altPhone,
  onEdit,
  onDelete,
  onAltNumber,
  onSendFlag,
  unsubscribed = false,
  stage,
  status,
  statusColor,
  onEditStatus,
  ownerName,
  ownerStaffId,
  unassigned,
  onAssignToMe,
  onCall,
  isClaiming,
  children,
}: LeadHeroProps) {
  const { show } = useToast()
  const userId = useAuthStore((st) => st.user?.id ?? '')
  async function copyPhone() {
    if (!phone) return
    show(await copyText(phone) ? { title: 'Number copied', tone: 'success' } : { title: 'Could not copy the number', tone: 'error' })
  }

  const claimable = unassigned && Boolean(onAssignToMe)
  const [open, setOpen] = useState(false)
  const pill = 'inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border)] px-3.5 text-[13px] font-medium hover:bg-[var(--surface-hover)]'

  return (
    <section className="rounded-[var(--radius-card)] border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
      <div className="flex items-center gap-3">
        <Avatar name={name} size={46} />
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[17px] font-semibold leading-tight text-[var(--text-h)]">{name}</h1>
          {phone && (
            <span className="flex items-center gap-1">
              <span className="font-mono-num text-[13px] text-[var(--text)]">{phone}</span>
              <button type="button" onClick={copyPhone} aria-label="Copy number" className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                <Copy size={13} />
              </button>
            </span>
          )}
          {(status || stage || onEditStatus) && (
            <button
              type="button"
              onClick={onEditStatus}
              disabled={!onEditStatus}
              aria-label="Change stage and status"
              className="mt-0.5 flex max-w-full items-center gap-1.5 rounded-full py-0.5 pl-2 pr-2.5 text-[12px] font-semibold text-[var(--text-h)]"
              style={{ background: `color-mix(in srgb, ${statusColor || 'var(--accent)'} 16%, transparent)` }}
            >
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: statusColor || 'var(--accent)' }} />
              <span className="truncate">{[stage, status].filter(Boolean).join(' · ') || 'Set status'}</span>
              {onEditStatus && <Pencil size={11} className="shrink-0 text-[var(--text-muted)]" />}
            </button>
          )}
        </div>
        {/* Everything else about the contact, and the edit buttons, open from here. */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={onEdit ? 'Edit and details' : 'Details'}
          className={cn('flex h-9 w-9 shrink-0 items-center justify-center self-start rounded-full border border-[var(--border)]', open ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-h)] hover:bg-[var(--surface-hover)]')}
        >
          {open ? <X size={16} /> : onEdit ? <Pencil size={15} /> : <Info size={16} />}
        </button>
      </div>

      {unsubscribed && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[var(--error)]">
          <BellOff size={13} className="shrink-0" /> Unsubscribed from WhatsApp
        </p>
      )}
      {children && <div className="mt-1.5 flex flex-wrap gap-1.5">{children}</div>}

      {open && (
        <div className="mt-2.5 border-t border-[var(--border)] pt-1 text-[13px]">
          {ownerName && (
            <DetailRow icon={UserRound} label="Assigned to">
              <span className="truncate">{ownerStaffId && ownerStaffId === userId ? 'You' : ownerName}</span>
            </DetailRow>
          )}
          {email && (
            <DetailRow icon={Mail} label="Email">
              <span className="truncate">{email}</span>
            </DetailRow>
          )}
          {(altPhone || onAltNumber) && (
            <DetailRow icon={PhoneForwarded} label="Alt. number">
              {altPhone && <span className="font-mono-num">{altPhone}</span>}
              {altPhone && onAltNumber && (
                <button type="button" onClick={onAltNumber} aria-label="Change alternative number" className="flex h-8 w-8 items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)]">
                  <Pencil size={13} />
                </button>
              )}
              {!altPhone && (
                <button type="button" onClick={onAltNumber} className="inline-flex h-8 items-center gap-1 font-semibold text-[var(--accent-strong)]">
                  <Plus size={14} /> Add
                </button>
              )}
            </DetailRow>
          )}
          {addedAt && (
            <DetailRow icon={CalendarPlus} label="Added">
              {formatDate(addedAt)}
            </DetailRow>
          )}
          {unassigned && <p className="py-1.5 text-[12.5px] text-[var(--text-muted)]">Unassigned. Claim it to make it yours; calling it also assigns it to you.</p>}
          {(onEdit || onDelete) && (
            <div className="mt-1.5 flex gap-2">
              {onEdit && (
                <button type="button" onClick={onEdit} className={cn(pill, 'text-[var(--text-h)]')}>
                  <Pencil size={13} /> Edit contact
                </button>
              )}
              {onDelete && (
                <button type="button" onClick={onDelete} className={cn(pill, 'ml-auto text-[var(--error)]')}>
                  <Trash2 size={14} /> Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* One equal column per action. Unassigned: Claim is the filled button. Assigned: Call is. */}
      <div className="mx-auto mt-2.5 flex max-w-md items-start border-t border-[var(--border)] pt-2.5">
        {claimable && (
          <HeroAction label={isClaiming ? 'Claiming…' : 'Claim'} aria="Claim this lead" onClick={onAssignToMe} disabled={isClaiming} primary>
            {isClaiming ? <Spinner size={16} /> : <Hand size={17} />}
          </HeroAction>
        )}
        {phone && onCall && (
          <HeroAction label="Call" aria={`Call ${phone}`} onClick={onCall} disabled={isClaiming} primary={!claimable}>
            <Phone size={17} />
          </HeroAction>
        )}
        <LeadWhatsAppButtons contactId={contactId} phone={phone} countryCode={countryCode} ownerStaffId={ownerStaffId} size="tile" />
        {onSendFlag && (
          <HeroAction label="Send flag" aria="Send flag" onClick={onSendFlag} tone="bg-[var(--warning-bg)] text-[var(--warning)]">
            <Flag size={17} />
          </HeroAction>
        )}
      </div>
    </section>
  )
}

function HeroAction({
  label,
  aria,
  onClick,
  disabled,
  primary,
  tone = 'bg-[var(--accent-bg)] text-[var(--accent-strong)]',
  children,
}: {
  label: string
  aria: string
  onClick?: () => void
  disabled?: boolean
  primary?: boolean
  tone?: string
  children: React.ReactNode
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={aria} className="flex min-w-0 flex-1 flex-col items-center gap-1 disabled:opacity-60">
      <span className={cn('flex h-10 w-10 items-center justify-center rounded-full', primary ? 'bg-[var(--accent)] text-white shadow-[var(--shadow-sm)]' : tone)}>{children}</span>
      <span className="text-[11.5px] font-medium text-[var(--text-h)]">{label}</span>
    </button>
  )
}

function DetailRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-10 min-w-0 items-center gap-2.5">
      <Icon size={15} className="shrink-0 text-[var(--text-muted)]" />
      <span className="shrink-0 text-[var(--text-muted)]">{label}</span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right font-medium text-[var(--text-h)]">{children}</span>
    </div>
  )
}
