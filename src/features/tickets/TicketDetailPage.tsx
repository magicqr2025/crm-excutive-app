import { Fragment, type ReactNode, useState } from 'react'
import { formatDate } from '@/lib/dateFormat'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, CalendarClock, CheckCircle2, Clock, Folder, Link2, Lock, RotateCcw, Send, User, MoreVertical, UserCheck, XCircle, MessagesSquare, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { Dialog } from '@/components/ui/Dialog'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useAddTicketComment, useSetTicketStatus, useStaffList, useTicket, useTriageTicket } from '@/api/queries'
import type { TicketComment, TicketDetail, TicketPriority, TicketStatus } from '@/api/ticketsApi'
import { useAuthStore } from '@/store/useAuthStore'
import { AttachmentLink, AttachmentPicker, CloudImages } from './TicketAttachments'
import { DeclineTicketDialog } from './DeclineTicketDialog'
import { ChoiceField } from './ChoiceField'
import {
  TICKET_PRIORITY_LABEL,
  TICKET_PRIORITY_OPTIONS,
  TICKET_PRIORITY_TONE,
  TICKET_STATUS_LABEL,
  TICKET_STATUS_TONE,
  TICKET_TYPE_LABEL,
  TICKET_TYPE_TONE,
  formatDateTime,
  getTicketPermissions,
  isActiveTicket,
  statusChoices,
  ticketNumber,
  timeAgo,
} from './ticketUi'

function Row({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: ReactNode }) {
  return (
    <div className="grid grid-cols-[1.75rem_6.5rem_minmax(0,1fr)] items-center gap-x-2.5 px-3 py-2">
      <span aria-hidden className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-bg)] text-[var(--accent-strong)]">
        <Icon size={14} />
      </span>
      <dt className="text-[12px] font-medium text-[var(--text-muted)]">{label}</dt>
      <dd className="min-w-0 break-words text-right text-[13px] font-semibold text-[var(--text-h)]">{value}</dd>
    </div>
  )
}

const CARD = 'rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]'

function ActionButton({ icon: Icon, label, color, disabled, onClick }: { icon: LucideIcon; label: string; color: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className="flex min-w-16 flex-1 flex-col items-center gap-1 rounded-xl py-1 text-[11.5px] font-semibold text-[var(--text-h)] hover:bg-[var(--surface-hover)] disabled:opacity-50">
      <span aria-hidden className="flex h-10 w-10 items-center justify-center rounded-full text-white" style={{ background: color }}>
        <Icon size={18} />
      </span>
      {label}
    </button>
  )
}

function CommentRow({ comment, isOwn }: { comment: TicketComment; isOwn: boolean }) {
  if (comment.is_system) {
    return (
      <p className="mx-auto w-fit max-w-full rounded-full bg-[var(--surface-hover)] px-3 py-1 text-center text-[11.5px] text-[var(--text-muted)]">
        {comment.body} · {comment.author_name ?? 'System'} · {timeAgo(comment.created_at)}
      </p>
    )
  }
  return (
    <div className={`flex items-end gap-2 ${isOwn ? 'flex-row-reverse' : ''}`}>
      {!isOwn && <Avatar name={comment.author_name ?? 'Unknown'} size={28} />}
      <div
        className={`min-w-0 max-w-[85%] rounded-2xl px-3 py-2 shadow-[var(--shadow-sm)] ${isOwn ? 'rounded-br-sm' : 'rounded-bl-sm'} ${
          comment.is_internal ? 'border border-[var(--warning-border)] bg-[var(--warning-bg)]' : isOwn ? 'border border-[var(--accent-border)] bg-[var(--accent-bg)]' : 'border border-[var(--border)] bg-[var(--surface)]'
        }`}
      >
        <p className="text-[11.5px] font-semibold text-[var(--accent-strong)]">{isOwn ? 'You' : (comment.author_name ?? 'Unknown')}</p>
        {comment.body && <p className="whitespace-pre-wrap break-words text-[13.5px] leading-snug text-[var(--text-h)]">{comment.body}</p>}
        <CloudImages files={comment.cloud_files} />
        {comment.attachments.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {comment.attachments.map((a) => (
              <AttachmentLink key={a.id} attachment={a} />
            ))}
          </div>
        )}
        <p title={formatDateTime(comment.created_at)} className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-[var(--text-muted)]">
          {comment.is_internal && <Lock size={9} aria-label="Internal note" />}
          {timeAgo(comment.created_at)}
        </p>
      </div>
    </div>
  )
}

function ReplyBox({ ticketId, internal }: { ticketId: string; internal: boolean }) {
  const { show } = useToast()
  const addComment = useAddTicketComment()
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const canSend = (body.trim() !== '' || files.length > 0) && !addComment.isPending

  function send() {
    addComment.mutate(
      { id: ticketId, body: body.trim(), isInternal: internal, files },
      {
        onSuccess: () => {
          setBody('')
          setFiles([])
        },
        onError: (err) => show({ title: err instanceof Error ? err.message : 'Could not send the reply', tone: 'error' }),
      },
    )
  }

  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-1.5 px-1 text-[11.5px] font-medium text-[var(--text-muted)]">
        {internal ? <Lock size={11} aria-hidden /> : <Send size={11} aria-hidden />}
        {internal ? 'Only your team sees this' : 'Sent to the customer'}
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <AttachmentPicker files={files} onChange={setFiles} compact />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={1} maxLength={10000} placeholder={internal ? 'Message your team…' : 'Write a reply…'} aria-label={internal ? 'Team message' : 'Reply'} className="max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-3xl bg-[var(--surface)] px-4 py-2.5 [field-sizing:content]" />
        <button
          type="button"
          disabled={!canSend}
          onClick={send}
          aria-label={addComment.isPending ? 'Sending' : internal ? 'Send to team' : 'Send reply'}
          title={internal ? 'Send to team' : 'Reply'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white disabled:opacity-45 ${internal ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'}`}
        >
          <Send size={18} />
        </button>
      </div>
    </div>
  )
}

export function TicketDetailPage() {
  const { ticketId } = useParams()
  const navigate = useNavigate()
  const { data: ticket, isLoading, error } = useTicket(ticketId)

  if (isLoading) return <PageLoader />
  if (!ticket) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <XCircle size={24} className="text-[var(--text-muted)]" />
        <p className="text-[14px] font-medium text-[var(--text-h)]">Could not open this ticket</p>
        <p className="text-[13px] text-[var(--text-muted)]">{error instanceof Error ? error.message : 'It may not exist, or you may not have access to it.'}</p>
        <Button size="sm" variant="secondary" onClick={() => navigate('/tickets')}>
          <ArrowLeft size={14} /> Back to tickets
        </Button>
      </div>
    )
  }
  return <Loaded key={ticket.id} ticket={ticket} />
}

function Loaded({ ticket }: { ticket: TicketDetail }) {
  const { show } = useToast()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { data: staff = [] } = useStaffList()
  const setStatus = useSetTicketStatus()
  const triage = useTriageTicket()
  const can = getTicketPermissions(ticket, userId, isAdmin)
  const busy = setStatus.isPending

  const fail = (fallback: string) => (err: unknown) => show({ title: err instanceof Error ? err.message : fallback, tone: 'error' })

  const [declining, setDeclining] = useState(false)
  // Staff who may write notes get two tabs; everyone else sees one plain conversation.
  const [teamTab, setTeamTab] = useState(true)
  const [managing, setManaging] = useState(false)

  function moveTo(status: TicketStatus, done?: string, reason?: string) {
    // Declining needs a reason, so it goes through the dialog first.
    if (status === 'declined' && !reason) {
      setManaging(false)
      setDeclining(true)
      return
    }
    setStatus.mutate(
      { id: ticket.id, status, reason },
      {
        onSuccess: () => {
          setDeclining(false)
          const message = done ?? (status === 'resolved' ? 'Resolved and closed' : undefined)
          if (message) show({ title: message, tone: 'success' })
        },
        onError: fail('Could not update the status'),
      },
    )
  }

  function triageChange(patch: { priority?: TicketPriority; assignToStaffId?: string | null }) {
    triage.mutate({ id: ticket.id, patch }, { onSuccess: () => show({ title: 'Ticket updated', tone: 'success' }), onError: fail('Could not update the ticket') })
  }

  const fromPublicPage = ticket.requester_type === 'public_page'
  const raiserName = fromPublicPage ? (ticket.customer_name ?? 'Customer') : (ticket.raised_by_name ?? (ticket.raised_via_api ? 'API integration' : null))
  const customer = [ticket.contact_name ?? ticket.customer_name, ticket.customer_phone, ticket.customer_email].filter(Boolean).join(' · ')
  const leadEvent = ticket.comments[0]?.is_system ? ticket.comments[0] : null
  const staffName = (s: { first_name: string | null; last_name: string | null; user_id: string }) => `${s.first_name ?? ''} ${s.last_name ?? ''}`.trim() || s.user_id

  const actions = [
    can.manage && isActiveTicket(ticket) && ticket.status !== 'resolved' && { label: 'Resolve', icon: CheckCircle2, color: 'var(--success)', run: () => moveTo('resolved', 'Resolved and closed') },
    can.manage && isActiveTicket(ticket) && { label: 'Decline', icon: Ban, color: 'var(--warning)', run: () => moveTo('declined') },
    (can.manage || can.close) && ticket.status !== 'closed' && ticket.status !== 'declined' && { label: 'Close', icon: XCircle, color: 'var(--error)', run: () => moveTo('closed', 'Ticket closed') },
    (can.manage || (can.reopen && ticket.status !== 'declined')) && (ticket.status === 'closed' || ticket.status === 'resolved' || ticket.status === 'declined') && { label: 'Reopen', icon: RotateCcw, color: 'var(--accent)', run: () => moveTo('open', 'Ticket reopened') },
  ].filter((a) => !!a)
  const onTeam = can.internalNote && teamTab
  const messages = leadEvent ? ticket.comments.slice(1) : ticket.comments
  const shownMessages = can.internalNote ? messages.filter((c) => c.is_internal === teamTab) : messages
  const canOpenManage = can.manage || can.triage || actions.length > 0
  const images = ticket.attachments.length + ticket.cloud_files.length

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <DeclineTicketDialog open={declining} busy={setStatus.isPending} onClose={() => setDeclining(false)} onDecline={(reason) => moveTo('declined', 'Ticket declined', reason)} />

      <div className="mx-auto w-full max-w-3xl space-y-3 p-3 sm:p-4">
        <section className={`${CARD} space-y-2.5 p-3`}>
          <div className="flex items-center gap-2 text-[12px] text-[var(--text-muted)]">
            <span className="font-semibold tabular-nums text-[var(--accent-strong)]">{ticketNumber(ticket.number)}</span>
            <span title={formatDateTime(ticket.created_at)} className="min-w-0 flex-1 truncate">· {timeAgo(ticket.created_at)}</span>
            {canOpenManage && (
              <button type="button" onClick={() => setManaging(true)} aria-label="Manage ticket" title="Manage ticket" className="-my-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-h)] hover:bg-[var(--surface-hover)]">
                <MoreVertical size={19} />
              </button>
            )}
          </div>
          <h1 className="break-words text-[18px] font-semibold leading-snug text-[var(--text-h)]">{ticket.subject}</h1>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={TICKET_STATUS_TONE[ticket.status]}>{TICKET_STATUS_LABEL[ticket.status]}</Badge>
            <Badge tone={TICKET_PRIORITY_TONE[ticket.priority]}>{TICKET_PRIORITY_LABEL[ticket.priority]} priority</Badge>
            <Badge tone={TICKET_TYPE_TONE[ticket.ticket_type]}>{TICKET_TYPE_LABEL[ticket.ticket_type]}</Badge>
          </div>
          <div className="border-t border-[var(--border)] pt-2.5">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Description</p>
            <p className="whitespace-pre-wrap break-words text-[14.5px] leading-relaxed text-[var(--text-h)]">{ticket.description}</p>
          </div>
          {images > 0 && (
            <div className="border-t border-[var(--border)] pt-2.5">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-[var(--text-muted)]">Attachments · {images}</p>
              {ticket.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {ticket.attachments.map((a) => (
                    <AttachmentLink key={a.id} attachment={a} />
                  ))}
                </div>
              )}
              <CloudImages files={ticket.cloud_files} />
            </div>
          )}
        </section>

        <section className={`${CARD} overflow-hidden`}>
          <h2 className="border-b border-[var(--border)] px-3 py-2.5 text-[13.5px] font-semibold text-[var(--text-h)]">Details</h2>
          <dl className="divide-y divide-[var(--border)]">
            {raiserName && <Row icon={User} label="Raised by" value={raiserName} />}
            <Row icon={UserCheck} label="Assigned to" value={ticket.assigned_to_name ?? 'Not assigned yet'} />
            <Row icon={Folder} label="Category" value={ticket.category_name ?? '—'} />
            {(!fromPublicPage || customer) && (
              <Row
                icon={User}
                label="Customer"
                value={
                  customer
                    ? customer.split(' · ').map((line) => (
                        <span key={line} className="block">
                          {line}
                        </span>
                      ))
                    : '—'
                }
              />
            )}
            <Row icon={Link2} label="Page URL" value={ticket.product_name ?? '—'} />
            <Row icon={CalendarClock} label="Created" value={formatDateTime(ticket.created_at)} />
            <Row icon={Clock} label="Last update" value={formatDateTime(ticket.updated_at)} />
            {ticket.resolved_at && <Row icon={CheckCircle2} label="Resolved" value={formatDateTime(ticket.resolved_at)} />}
            {ticket.closed_at && <Row icon={XCircle} label="Closed" value={formatDateTime(ticket.closed_at)} />}
            {ticket.declined_at && <Row icon={Ban} label="Declined" value={formatDateTime(ticket.declined_at)} />}
            {ticket.decline_reason && <Row icon={Ban} label="Decline reason" value={ticket.decline_reason} />}
          </dl>
        </section>

        {managing && (
          <Dialog open onClose={() => setManaging(false)} variant="sheet" className="sm:max-w-md">
            <Dialog.Header>
              <Dialog.Title>Manage {ticketNumber(ticket.number)}</Dialog.Title>
              <Dialog.CloseButton onClose={() => setManaging(false)} />
            </Dialog.Header>
            <Dialog.Body className="space-y-3">
              {can.manage && <ChoiceField label="Status" value={ticket.status} disabled={busy} options={statusChoices(ticket.status)} onChange={(v) => moveTo(v as TicketStatus)} />}
              {can.triage && (
                <>
                  <ChoiceField label="Priority" value={ticket.priority} disabled={triage.isPending} options={TICKET_PRIORITY_OPTIONS} onChange={(v) => triageChange({ priority: v as TicketPriority })} />
                  <ChoiceField
                    label="Assigned to"
                    value={ticket.assign_to_staff_id ?? ''}
                    disabled={triage.isPending}
                    options={[{ value: '', label: 'Unassigned' }, ...staff.map((m) => ({ value: m.user_id, label: staffName(m) }))]}
                    onChange={(v) => triageChange({ assignToStaffId: v === '' ? null : v })}
                  />
                </>
              )}
              {actions.length > 0 && (
                <div className="flex gap-1 border-t border-[var(--border)] pt-2">
                  {actions.map((a) => (
                    <ActionButton key={a.label} icon={a.icon} label={a.label} color={a.color} disabled={busy} onClick={a.run} />
                  ))}
                </div>
              )}
            </Dialog.Body>
          </Dialog>
        )}
        {!can.manage && !can.close && !can.reopen && <p className="px-1 text-[12px] text-[var(--text-muted)]">Only the assignee or an admin can change this ticket&apos;s status.</p>}

        <section className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)]">
          <header className={`flex items-center gap-2.5 px-3 py-3 text-white ${onTeam ? 'bg-[linear-gradient(120deg,#b45309,#d97706)]' : 'bg-[linear-gradient(120deg,var(--accent),var(--accent-strong))]'}`}>
            <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
              {onTeam ? <Lock size={18} /> : <MessagesSquare size={18} />}
            </span>
            <div className="min-w-0">
              <h2 className="text-[14.5px] font-semibold leading-tight">{onTeam ? 'Team chat' : 'Conversation'}</h2>
              <p className="truncate text-[11.5px] text-white/85">{onTeam ? 'Private to your team' : ticket.assigned_to_name ? `Handled by ${ticket.assigned_to_name}` : 'Not assigned yet'}</p>
            </div>
          </header>
          {can.internalNote && (
            <div role="tablist" aria-label="Conversation" className="m-2 grid grid-cols-2 gap-1 rounded-full bg-[var(--surface-hover)] p-1">
              {[true, false].map((team) => {
                const count = messages.filter((c) => !c.is_system && c.is_internal === team).length
                const on = teamTab === team
                return (
                  <button
                    key={String(team)}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setTeamTab(team)}
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-full text-[12.5px] font-semibold ${on ? `text-white ${team ? 'bg-[var(--warning)]' : 'bg-[var(--accent)]'}` : 'text-[var(--text-h)]'}`}
                  >
                    {team ? <Lock size={13} aria-hidden /> : <User size={13} aria-hidden />}
                    {team ? 'Team chat' : 'Customer reply'}
                    {count > 0 && <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-white/25' : 'bg-[var(--surface)]'}`}>{count}</span>}
                  </button>
                )
              })}
            </div>
          )}
          <div className="max-h-[55vh] min-h-40 space-y-2.5 overflow-y-auto border-y border-[var(--border)] bg-[var(--surface-hover)] bg-[radial-gradient(var(--border)_1px,transparent_1px)] px-3 py-3 [background-size:16px_16px]">
            {leadEvent && !onTeam && <CommentRow comment={leadEvent} isOwn={false} />}
            {shownMessages.length === 0 && (
              <div className="flex flex-col items-center gap-1.5 py-6 text-[12.5px] text-[var(--text-muted)]">
                <MessagesSquare size={24} aria-hidden />
                {onTeam ? 'No team messages yet. Start the discussion.' : 'No replies yet.'}
              </div>
            )}
            {shownMessages.map((c, i) => {
              const day = formatDate(c.created_at)
              return (
                <Fragment key={c.id}>
                  {(i === 0 || formatDate(shownMessages[i - 1].created_at) !== day) && (
                    <p className="mx-auto w-fit rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">{day}</p>
                  )}
                  <CommentRow comment={c} isOwn={c.author_id === userId} />
                </Fragment>
              )
            })}
          </div>
          <div className="p-3">
            {ticket.status === 'closed' || ticket.status === 'declined' ? (
              <p className="rounded-lg bg-[var(--surface-hover)] px-3 py-2 text-[12.5px] text-[var(--text-muted)]">
                This ticket is {ticket.status}.{can.manage || (can.reopen && ticket.status === 'closed') ? ' Reopen it to reply.' : ''}
              </p>
            ) : (
              <>
                {/* Both stay mounted, so switching tabs never loses or moves a half-written message. */}
                <div hidden={onTeam}>
                  <ReplyBox ticketId={ticket.id} internal={false} />
                </div>
                {can.internalNote && (
                  <div hidden={!onTeam}>
                    <ReplyBox ticketId={ticket.id} internal />
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
