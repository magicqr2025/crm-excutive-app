import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import {
  Bell,
  CalendarClock,
  ChevronDown,
  Clock,
  ExternalLink,
  Handshake,
  Layers,
  ListChecks,
  Megaphone,
  MessagesSquare,
  Package,
  Pencil,
  PhoneCall,
  Plus,
  Repeat,
  StickyNote,
  Tag,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Textarea } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import {
  useAddLeadNote,
  useCallLogsForLead,
  useContactActiveFollowups,
  useContactSubscriptions,
  useContactTasks,
  useDeals,
  useLeadActivity,
  useLeadForContact,
  useLeadNotes,
  useMeetings,
  useStaffList,
} from '@/api/queries'
import type { Conversation } from '@/api/inboxApi'
import { ChatAdminControls } from './admin/ChatAdminControls'
import { AddFollowupDialog, EditLeadDialog } from '@/features/contacts/lead/LeadForms'
import { followupInstant, formatRupees, whenLabel } from '@/features/contacts/lead/leadMath'
import type { LeadField } from '@/features/followups/LeadUpdatePanel'
import { useAuthStore, useCan } from '@/store/useAuthStore'
import { formatDate as fmtDate } from '@/lib/dateFormat'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/followupFormat'
import { cn } from '@/lib/utils'
import { TASK_STATUS_LABEL, TASK_STATUS_TONE, isOpenTask } from '@/features/tasks/taskUi'

/** A collapsible card; the first ones start open, the rest are one tap away. `action` is a small button (a pencil) beside the title. */
function Section({
  title,
  icon: Icon,
  count,
  defaultOpen = true,
  action,
  children,
}: {
  title: string
  icon: LucideIcon
  count?: number
  defaultOpen?: boolean
  action?: ReactNode
  children: ReactNode
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <section className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
      <div className="flex items-center hover:bg-[var(--surface-hover)]">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2 px-3.5 py-2.5 text-left">
          <Icon size={14} className="shrink-0 text-[var(--accent-strong)]" />
          <span className="flex-1 truncate text-[12px] font-semibold uppercase tracking-wide text-[var(--text-h)]">{title}</span>
          {count !== undefined && count > 0 && (
            <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-muted)]">{count}</span>
          )}
          <ChevronDown size={14} className={cn('shrink-0 text-[var(--text-muted)] transition-transform', !open && '-rotate-90')} />
        </button>
        {action && <div className="pr-2.5">{action}</div>}
      </div>
      {open && <div className="border-t border-[var(--border)] px-3.5 py-3 text-[13px]">{children}</div>}
    </section>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-[12.5px] text-[var(--text-muted)]">{children}</p>

function PencilButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent-strong)]"
    >
      <Pencil size={13} />
    </button>
  )
}

function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--border)] py-2 text-[12.5px] font-medium text-[var(--text-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent-strong)]"
    >
      <Plus size={13} /> {label}
    </button>
  )
}

function InfoRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-3 text-[12.5px]">
      <span className="shrink-0 text-[var(--text-muted)]">{label}</span>
      <span className="min-w-0 truncate text-right font-medium text-[var(--text-h)]">{children}</span>
    </div>
  )
}

function Chips({ names, empty }: { names: string[]; empty: string }) {
  if (names.length === 0) return <Empty>{empty}</Empty>
  return (
    <div className="flex flex-wrap gap-1.5">
      {names.map((n, i) => (
        <Badge key={`${n}-${i}`}>{n}</Badge>
      ))}
    </div>
  )
}

function Notes({ leadId }: { leadId: string }) {
  const { show } = useToast()
  const { data: notes = [], isLoading } = useLeadNotes(leadId)
  const addNote = useAddLeadNote(leadId)
  const [draft, setDraft] = useState('')

  function submit() {
    const content = draft.trim()
    if (!content || addNote.isPending) return
    addNote.mutate(content, {
      onSuccess: () => setDraft(''),
      onError: (err) => show({ title: err instanceof Error ? err.message : "Couldn't save the note", tone: 'error' }),
    })
  }

  return (
    <div className="space-y-2.5">
      <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a note…" rows={2} className="min-h-[60px] rounded-lg py-2" />
      <Button size="sm" onClick={submit} disabled={!draft.trim() || addNote.isPending}>
        {addNote.isPending ? 'Saving…' : 'Add note'}
      </Button>
      {isLoading ? (
        <p className="text-[12.5px] text-[var(--text-muted)]">Loading…</p>
      ) : notes.length === 0 ? (
        <Empty>No notes yet.</Empty>
      ) : (
        <ul className="space-y-2">
          {notes.map((n) => (
            <li key={n.id} className="rounded-lg bg-[var(--surface-hover)] px-3 py-2">
              <p className="whitespace-pre-wrap break-words text-[13px] text-[var(--text-h)]">{n.content}</p>
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">{fmtDate(n.created_at)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A live HH:MM:SS countdown to the 24-hour session close — decides whether a template is needed. */
function MessagingWindowCard({ sessionExpiresAt }: { sessionExpiresAt: string | null }) {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!sessionExpiresAt) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [sessionExpiresAt])

  const remainingMs = sessionExpiresAt ? new Date(sessionExpiresAt).getTime() - now : 0
  const open = remainingMs > 0
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000))
  const parts = [Math.floor(totalSeconds / 3600), Math.floor((totalSeconds % 3600) / 60), totalSeconds % 60]

  return (
    <div
      className={cn(
        'flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3',
        open ? 'border-[var(--accent-border)] bg-[var(--accent-bg)]' : 'border-[var(--border)] bg-[var(--surface)]',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <Clock size={16} className={cn('shrink-0', open ? 'text-[var(--success)]' : 'text-[var(--warning)]')} />
        <span className="min-w-0">
          <span className="block text-[12.5px] font-semibold text-[var(--text-h)]">{open ? '24-hour window open' : 'Window closed'}</span>
          <span className="block text-[11.5px] text-[var(--text-muted)]">{open ? 'Any message can be sent' : 'Only approved templates can be sent'}</span>
        </span>
      </span>
      {open && (
        <span className="flex shrink-0 gap-1">
          {parts.map((p, i) => (
            <span key={i} className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--text-h)]">
              {String(p).padStart(2, '0')}
            </span>
          ))}
        </span>
      )}
    </div>
  )
}

const CHAT_DETAILS_OPEN_KEY = 'inbox-chat-details-open'

/** Closed unless this person opened it earlier (a per-viewer convenience, so it never has to work). */
function readChatDetailsOpen(): boolean {
  try {
    return localStorage.getItem(CHAT_DETAILS_OPEN_KEY) === 'true'
  } catch {
    return false
  }
}

const SUB_TONE = { active: 'success', expired: 'error', renewed: 'neutral', cancelled: 'neutral', lost: 'error' } as const
const DEAL_TONE = { accepted: 'success', created: 'info', canceled: 'neutral' } as const
const PAY_TONE = { paid: 'success', partial: 'warning', unpaid: 'error' } as const

/**
 * Everything about the person behind a chat, one tap from the conversation: the 24-hour window, who the chat is assigned to,
 * their pipelines, labels and groups, the counts, the next follow-up and meeting, tasks, details, deals, subscriptions,
 * notes and recent activity. The admin app shows the same as a right-hand column.
 */
export function ConversationInfoSheet({ conversation, open, onClose }: { conversation: Conversation; open: boolean; onClose: () => void }) {
  const navigate = useNavigate()
  const location = useLocation()
  const queryClient = useQueryClient()
  const contactId = open ? conversation.contactId : null
  const { data: lead, isLoading: loadingLead, isError: leadFailed } = useLeadForContact(contactId, conversation.contactPhone)
  const leadId = lead?.id ?? null
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const canTasks = useCan('tasks')
  const canAddTask = useCan('tasks', 'add')
  const canGroups = useCan('contact_groups', 'add')
  const canEditPipelines = useCan('lead_campaigns', 'edit')
  const canEditProducts = useCan('products', 'edit')
  const { data: followups = [] } = useContactActiveFollowups(contactId ?? '')
  const { data: tasks = [] } = useContactTasks(contactId)
  const { data: dealData } = useDeals(contactId ?? undefined)
  const { data: allMeetings = [] } = useMeetings(contactId ?? undefined)
  const { data: callLogs = [] } = useCallLogsForLead(leadId)
  const { data: subscriptions = [] } = useContactSubscriptions(contactId ?? '')
  const { data: activity = [] } = useLeadActivity(leadId)
  const { data: staff = [] } = useStaffList()

  const [editField, setEditField] = useState<LeadField | null>(null)
  const [addingFollowup, setAddingFollowup] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(readChatDetailsOpen)
  // Read once per open — enough for "overdue".
  const [now] = useState(() => Date.now())

  function toggleDetails() {
    const next = !detailsOpen
    setDetailsOpen(next)
    try {
      localStorage.setItem(CHAT_DETAILS_OPEN_KEY, String(next))
    } catch {
      // the choice just isn't remembered
    }
  }

  const assignedName = conversation.assignedAgentId
    ? [staff.find((s) => s.user_id === conversation.assignedAgentId)?.first_name, staff.find((s) => s.user_id === conversation.assignedAgentId)?.last_name].filter(Boolean).join(' ')
    : ''
  const nextFollowup = [...followups]
    .map((f) => ({ f, at: followupInstant(f) }))
    .filter((x): x is { f: (typeof followups)[number]; at: Date } => x.at !== null)
    .sort((a, b) => a.at.getTime() - b.at.getTime())[0]
  const meetings = allMeetings.filter((m) => m.contact_id === conversation.contactId)
  const nextMeeting = meetings
    .filter((m) => m.meeting_status === 'scheduled')
    .sort((a, b) => new Date(a.meeting_time).getTime() - new Date(b.meeting_time).getTime())[0]
  const openTasks = tasks.filter(isOpenTask)
  const deals = dealData?.deals ?? []
  const recentDeals = [...deals].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 3)
  const resolved = conversation.status === 'resolved'
  // A single-lead response may carry no labels; the chat's own tags are the fallback.
  const labelNames = lead?.labels?.length ? lead.labels.map((l) => l.name) : (conversation.tags ?? [])
  const recentActivity = activity.slice(0, 6)

  function openTab(tab: string) {
    if (!lead) return
    onClose()
    navigate(`/contacts/${lead.id}?tab=${tab}`)
  }

  function addTask() {
    if (!conversation.contactId) return
    const params = new URLSearchParams({ contact_id: conversation.contactId, contact_name: conversation.contactName, return: location.pathname + location.search })
    if (conversation.contactPhone) params.set('contact_phone', conversation.contactPhone)
    onClose()
    navigate(`/tasks/new?${params}`)
  }

  function closeEdit() {
    setEditField(null)
    // The edit saves through the contact's own forms, which don't know about this sheet's copy of the lead or the chat list's labels.
    for (const key of ['lead-for-contact', 'conversations']) queryClient.invalidateQueries({ queryKey: [key] })
  }

  const stats: { icon: LucideIcon; label: string; value: number; tab: string }[] = [
    { icon: PhoneCall, label: 'Calls', value: callLogs.length, tab: 'calls' },
    { icon: CalendarClock, label: 'Meetings', value: meetings.length, tab: 'meeting' },
    { icon: Bell, label: 'Follow-ups', value: followups.length, tab: 'followup' },
    { icon: Handshake, label: 'Deals', value: deals.length, tab: 'deal' },
  ]

  return (
    <Dialog open={open} onClose={onClose}>
      <Dialog.Header>
        <Dialog.Title>Chat info</Dialog.Title>
        <Dialog.CloseButton onClose={onClose} />
      </Dialog.Header>
      <Dialog.Body className="space-y-3 bg-[var(--bg)]">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5">
          <Avatar name={conversation.contactName} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14.5px] font-semibold text-[var(--text-h)]">{conversation.contactName}</p>
            <p className="truncate text-[12.5px] text-[var(--text-muted)]">{conversation.contactPhone}</p>
          </div>
        </div>

        {lead && (
          <Link
            to={`/contacts/${lead.id}`}
            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-border)] bg-[var(--accent-bg)] px-3.5 py-2.5 text-[13px] font-medium text-[var(--accent-strong)]"
          >
            Open {conversation.contactName}'s profile <ExternalLink size={14} className="shrink-0" />
          </Link>
        )}

        <MessagingWindowCard sessionExpiresAt={conversation.sessionExpiresAt} />

        <Section title="Conversation" icon={MessagesSquare}>
          <dl className="space-y-2">
            {/* An admin changes it with the control below instead. */}
            {!isAdmin && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Assigned staff</dt>
                <dd className="font-medium text-[var(--text-h)]">{assignedName || '—'}</dd>
              </div>
            )}
            <div className="flex items-center justify-between gap-3">
              <dt className="text-[var(--text-muted)]">Status</dt>
              <dd>
                <Badge tone={resolved ? 'neutral' : 'success'}>{resolved ? 'Resolved' : 'Open'}</Badge>
              </dd>
            </div>
            {lead?.lead_status && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-[var(--text-muted)]">Lead status</dt>
                <dd>
                  <Badge tone="accent">{lead.lead_status}</Badge>
                </dd>
              </div>
            )}
          </dl>
          <ChatAdminControls conversation={conversation} lead={lead} leadUnknown={Boolean(contactId) && (loadingLead || leadFailed)} />
          <button
            type="button"
            onClick={toggleDetails}
            aria-expanded={detailsOpen}
            className="mt-2 flex w-full items-center gap-1.5 rounded-md py-1.5 text-left text-[12px] font-medium text-[var(--text-muted)] hover:text-[var(--text-h)]"
          >
            <span>{detailsOpen ? 'Hide chat details' : 'Show chat details'}</span>
            <ChevronDown size={14} className={cn('ml-auto shrink-0 transition-transform', detailsOpen && 'rotate-180')} />
          </button>
          {detailsOpen && (
            <div>
              <InfoRow label="Customer since">{lead?.created_at ? fmtDate(lead.created_at) : '—'}</InfoRow>
              <InfoRow label="Last message">{conversation.lastMessageAt ? fmtDate(conversation.lastMessageAt) : '—'}</InfoRow>
              <InfoRow label="WhatsApp messages">
                {lead?.contact_opted_out_at ? <Badge tone="error">Unsubscribed</Badge> : <Badge tone="success">Subscribed</Badge>}
              </InfoRow>
              {conversation.blocked && (
                <InfoRow label="Number">
                  <Badge tone="error">Blocked</Badge>
                </InfoRow>
              )}
            </div>
          )}
        </Section>

        {lead ? (
          <>
            <Section title="Labels" icon={Tag} action={<PencilButton label="Edit labels" onClick={() => setEditField('labels')} />}>
              <Chips names={labelNames} empty="No labels." />
            </Section>

            <Section title="Pipelines" icon={Megaphone} action={canEditPipelines ? <PencilButton label="Edit pipelines" onClick={() => setEditField('pipelines')} /> : undefined}>
              <Chips names={lead.lead_campaigns.map((c) => c.name)} empty="No pipeline allotted." />
            </Section>

            <Section title="Groups" icon={Users} action={canGroups ? <PencilButton label="Edit groups" onClick={() => setEditField('groups')} /> : undefined}>
              <Chips names={(lead.groups ?? []).map((g) => g.name)} empty="Not in any group." />
              {canGroups && !(lead.groups ?? []).length && <AddRow label="Add to a group" onClick={() => setEditField('groups')} />}
            </Section>

            <section className="grid grid-cols-4 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              {stats.map((s, i) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => openTab(s.tab)}
                  className={cn('flex flex-col items-center px-1 py-2.5 text-center hover:bg-[var(--surface-hover)]', i < 3 && 'border-r border-[var(--border)]')}
                >
                  <span className="text-[16px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{s.value}</span>
                  <span className="mt-1 flex items-center gap-1 text-[10.5px] text-[var(--text-muted)]">
                    <s.icon size={11} className="shrink-0" /> {s.label}
                  </span>
                </button>
              ))}
            </section>
          </>
        ) : (
          <>
            <Section title="Labels" icon={Tag}>
              <Chips names={conversation.tags ?? []} empty="No labels." />
            </Section>
            <Section title="Pipelines" icon={Megaphone}>
              <Empty>{loadingLead ? 'Loading…' : 'No pipeline allotted.'}</Empty>
            </Section>
            {!loadingLead && (
              <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-[12.5px] text-[var(--text-muted)]">
                This number isn't linked to a lead you can see yet, so groups, details, deals and activity aren't shown.
              </p>
            )}
          </>
        )}

        <Section title="Follow-up" icon={Bell}>
          {!nextFollowup ? (
            <Empty>Nothing scheduled.</Empty>
          ) : (
            <Link to={`/followups/${nextFollowup.f.id}`} className="flex items-center justify-between gap-2 hover:underline">
              <span className={cn('text-[var(--text-h)]', nextFollowup.at.getTime() < now && 'font-semibold text-[var(--error)]')}>{whenLabel(nextFollowup.at)}</span>
              <Badge tone={STATUS_TONE[nextFollowup.f.followup_status]}>{STATUS_LABEL[nextFollowup.f.followup_status]}</Badge>
            </Link>
          )}
          {!nextFollowup && conversation.contactId && <AddRow label="Add follow-up" onClick={() => setAddingFollowup(true)} />}
        </Section>

        {lead && (
          <Section title="Meeting" icon={CalendarClock}>
            {!nextMeeting ? (
              <Empty>Nothing scheduled.</Empty>
            ) : (
              <Link to={`/meetings/${nextMeeting.id}`} className="flex items-center justify-between gap-2 hover:underline">
                <span className={cn('text-[var(--text-h)]', new Date(nextMeeting.meeting_time).getTime() < now && 'font-semibold text-[var(--error)]')}>
                  {whenLabel(new Date(nextMeeting.meeting_time))}
                </span>
                {nextMeeting.meeting_type && <span className="text-[12px] capitalize text-[var(--text-muted)]">{nextMeeting.meeting_type}</span>}
              </Link>
            )}
          </Section>
        )}

        {canTasks && (
          <Section title="Tasks" icon={ListChecks} count={openTasks.length} defaultOpen={false}>
            {tasks.length === 0 ? (
              <Empty>No tasks linked to {conversation.contactName || 'this contact'} yet.</Empty>
            ) : (
              <ul className="space-y-2">
                {tasks.map((t) => (
                  <li key={t.id}>
                    <Link to={`/tasks/${t.id}`} className="flex items-start justify-between gap-2">
                      <span className="min-w-0 flex-1 truncate text-[var(--text-h)]">{t.title}</span>
                      <Badge tone={TASK_STATUS_TONE[t.status]}>{TASK_STATUS_LABEL[t.status]}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {canAddTask && conversation.contactId && <AddRow label="Add task" onClick={addTask} />}
          </Section>
        )}

        {lead && (
          <Section title="Details" icon={UserRound} defaultOpen={false}>
            <InfoRow label="Phone">{lead.contact_phone_with_country_code ?? lead.contact_phone ?? '—'}</InfoRow>
            {lead.contact_alt_phone && <InfoRow label="Alt. number">{lead.contact_alt_phone}</InfoRow>}
            <InfoRow label="Email">{lead.contact_email ?? '—'}</InfoRow>
            <InfoRow label="Assigned staff">{lead.assign_staff_name ?? '—'}</InfoRow>
            <InfoRow label="Lead added">{fmtDate(lead.created_at)}</InfoRow>
            {lead.deal_value && Number.isFinite(Number(lead.deal_value)) && <InfoRow label="Expected value">{formatRupees(Number(lead.deal_value))}</InfoRow>}
            <div className="mt-2 flex items-start justify-between gap-2 border-t border-[var(--border)] pt-2">
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                  <Package size={12} /> Products
                </p>
                <Chips names={(lead.products ?? []).map((p) => p.name)} empty="None." />
              </div>
              {canEditProducts && <PencilButton label="Edit products" onClick={() => setEditField('products')} />}
            </div>
            <div className="mt-2 flex items-start justify-between gap-2 border-t border-[var(--border)] pt-2">
              <div className="min-w-0 flex-1">
                <p className="mb-1.5 flex items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
                  <Layers size={12} /> Stage &amp; status
                </p>
                {lead.lead_status ? <Badge tone="accent">{lead.lead_status}</Badge> : <Empty>None.</Empty>}
              </div>
              <PencilButton label="Edit stage and status" onClick={() => setEditField('status')} />
            </div>
          </Section>
        )}

        <Section title="Deals" icon={Handshake} count={deals.length} defaultOpen={false}>
          {recentDeals.length === 0 ? (
            <Empty>No deals yet.</Empty>
          ) : (
            <ul className="space-y-2">
              {recentDeals.map((d) => (
                <li key={d.id} className="rounded-lg bg-[var(--surface-hover)] px-2.5 py-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 truncate text-[var(--text-h)]">{d.deal_name}</span>
                    <span className="shrink-0 font-medium tabular-nums text-[var(--text-h)]">{formatRupees(d.deal_amount)}</span>
                  </div>
                  {d.product_name && <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-muted)]">{d.product_name}</p>}
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <Badge tone={DEAL_TONE[d.status]} className="capitalize">
                      {d.status}
                    </Badge>
                    {d.status !== 'canceled' && (
                      <Badge tone={PAY_TONE[d.payment_status]} className="capitalize">
                        {d.payment_status}
                      </Badge>
                    )}
                  </div>
                  {d.status !== 'canceled' && (
                    <p className="mt-1 text-[11.5px] text-[var(--text-muted)]">
                      Received {formatRupees(d.net_paid_amount)}
                      {d.balance_amount > 0 && <> · Balance <span className="font-semibold text-[var(--warning)]">{formatRupees(d.balance_amount)}</span></>}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {deals.length > 3 && lead && (
            <button type="button" onClick={() => openTab('deal')} className="mt-2.5 text-[12px] font-medium text-[var(--accent-strong)] hover:underline">
              View all {deals.length}
            </button>
          )}
        </Section>

        {subscriptions.length > 0 && (
          <Section title="Subscriptions" icon={Repeat} count={subscriptions.length} defaultOpen={false}>
            <ul className="space-y-2">
              {subscriptions.map((s) => (
                <li key={s.id} className="flex items-center justify-between gap-2 rounded-lg bg-[var(--surface-hover)] px-2.5 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-[var(--text-h)]">{s.product_name ?? 'Subscription'}</span>
                    <span className="block text-[11px] text-[var(--text-muted)]">
                      Ends {fmtDate(s.end_date)}
                      {s.status === 'active' && s.days_left !== null ? ` · ${s.days_left} day${s.days_left === 1 ? '' : 's'} left` : ''}
                    </span>
                  </span>
                  <Badge tone={SUB_TONE[s.status]} className="shrink-0 capitalize">
                    {s.status}
                  </Badge>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Notes" icon={StickyNote} defaultOpen={false}>
          {lead ? <Notes leadId={lead.id} /> : loadingLead ? <PageLoader /> : <Empty>Notes are kept on the lead, and this contact has none you can see.</Empty>}
        </Section>

        {lead && (
          <Section title="Recent activity" icon={Clock} defaultOpen={false}>
            {recentActivity.length === 0 ? (
              <Empty>Nothing logged yet.</Empty>
            ) : (
              <ol className="relative ml-2 space-y-3 border-l border-[var(--border)] pl-4">
                {recentActivity.map((item) => (
                  <li key={item.id} className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-bg)]" />
                    <p className="line-clamp-2 text-[12.5px] text-[var(--text-h)]">{item.summary}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{fmtDate(item.created_at)}</p>
                  </li>
                ))}
              </ol>
            )}
            {activity.length > recentActivity.length && (
              <button type="button" onClick={() => openTab('timeline')} className="mt-2.5 text-[12px] font-medium text-[var(--accent-strong)] hover:underline">
                View all {activity.length}
              </button>
            )}
          </Section>
        )}
      </Dialog.Body>

      {lead && <EditLeadDialog field={editField} onClose={closeEdit} leadId={lead.id} />}
      {conversation.contactId && <AddFollowupDialog open={addingFollowup} onClose={() => setAddingFollowup(false)} contactId={conversation.contactId} />}
    </Dialog>
  )
}
