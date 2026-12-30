import { type ReactNode, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, ArrowRightLeft, CalendarClock, CalendarPlus, Check, Clock, Globe, IndianRupee, Mail, Pencil, Phone, Tag, Trash2, User, UserPlus, UserRound, Video, XCircle, type LucideIcon } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { RaisedBadge, RaisePriorityButton } from '@/components/shared/RaisePriority'
import { Button } from '@/components/ui/Button'
import { PageLoader } from '@/components/ui/Spinner'
import { useMeeting, useStaffList } from '@/api/queries'
import type { CrmMeeting } from '@/api/crmApi'
import { useAuthStore } from '@/store/useAuthStore'
import { telHref } from '@/lib/whatsapp'
import { MeetingActions } from './MeetingActions'
import { DeleteMeetingDialog } from './DeleteMeetingDialog'
import { MeetingDetails } from './MeetingDetails'
import { PreviousDiscussion } from './PreviousDiscussion'
import { MEETING_STATUS_LABEL, MEETING_STATUS_TONE, canEditDetails, formatMeetingWhen, getMeetingPermissions, isOverdue, isRescheduled, staffName } from './meetingUi'

const capitalize = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—')

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
      <h2 className="text-[13.5px] font-semibold text-[var(--text-h)]">{title}</h2>
      {children}
    </section>
  )
}

/** One fact as a tile: a coloured icon, what it is, and the value. */
function Fact({ icon: Icon, color, label, wide, children }: { icon: LucideIcon; color: string; label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-w-0 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-[var(--shadow-sm)] ${wide ? 'col-span-full' : ''}`}>
      <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <dt className="text-[10.5px] leading-tight text-[var(--text-muted)]">{label}</dt>
        <dd className="break-words text-[12.5px] font-semibold leading-tight text-[var(--text-h)]">{children}</dd>
      </div>
    </div>
  )
}

/** One moment in the meeting's history; a line joins it to the older one below. */
function Step({ icon: Icon, color, title, when, children }: { icon: LucideIcon; color: string; title: string; when: string; children?: ReactNode }) {
  return (
    <li className="group relative flex gap-2.5 pb-3 last:pb-0">
      <span aria-hidden className="absolute bottom-0 left-[15px] top-8 w-px bg-[var(--border)] group-last:hidden" />
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}>
        <Icon size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-semibold leading-tight text-[var(--text-h)]">{title}</p>
        <p className="text-[11.5px] text-[var(--text-muted)]">{when}</p>
        {children}
      </div>
    </li>
  )
}

/** What something was, and what it became. */
function Change({ from, to }: { from: string | null; to: string | null }) {
  return (
    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">
      {from && <span className="rounded-md bg-[var(--surface-hover)] px-2 py-0.5 text-[var(--text-muted)]">{from}</span>}
      <ArrowRight size={12} className="shrink-0 text-[var(--text-muted)]" aria-label="to" />
      {to && <span className="rounded-md bg-[var(--accent-bg)] px-2 py-0.5 font-semibold text-[var(--accent-strong)]">{to}</span>}
    </p>
  )
}

/** A round shortcut with its name under it. */
function Shortcut({ icon: Icon, label, href, to, external }: { icon: LucideIcon; label: string; href?: string; to?: string; external?: boolean }) {
  const cls = 'flex min-w-0 flex-1 flex-col items-center gap-1 text-[11.5px] font-medium text-[var(--text-h)]'
  const body = (
    <>
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-bg)] text-[var(--accent-strong)]">
        <Icon size={17} />
      </span>
      {label}
    </>
  )
  return to ? (
    <Link to={to} className={cls}>
      {body}
    </Link>
  ) : (
    <a href={href} className={cls} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {body}
    </a>
  )
}

export function MeetingDetailPage() {
  const { meetingId } = useParams()
  const navigate = useNavigate()
  const { data: meeting, isLoading, error } = useMeeting(meetingId)

  if (isLoading) return <PageLoader />
  if (!meeting) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <XCircle size={24} className="text-[var(--text-muted)]" />
        <p className="text-[14px] font-medium text-[var(--text-h)]">Could not open this meeting</p>
        <p className="text-[13px] text-[var(--text-muted)]">{error instanceof Error ? error.message : 'It may not exist, or you may not have access to it.'}</p>
        <Button size="sm" variant="secondary" onClick={() => navigate('/meetings')}>
          <ArrowLeft size={14} /> Back to meetings
        </Button>
      </div>
    )
  }
  return <Loaded key={meeting.id} meeting={meeting} />
}

function Loaded({ meeting }: { meeting: CrmMeeting }) {
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const { data: staff = [] } = useStaffList()
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const [deleting, setDeleting] = useState(false)
  // The server keeps a completed online booking; everything else an admin may delete.
  const keptBooking = Boolean(meeting.booking_id) && meeting.meeting_status !== 'scheduled' && meeting.meeting_status !== 'cancelled'

  const overdue = isOverdue(meeting)
  const can = getMeetingPermissions(meeting, userId, isAdmin)
  const canEdit = canEditDetails(meeting) && (isAdmin || meeting.created_by === userId || meeting.assign_to_staff_id === userId)
  const assignee = staffName(staff, meeting.assign_to_staff_id ?? meeting.created_by)
  const createdBy = meeting.source === 'booking' && !meeting.created_by ? 'Booked by the lead' : staffName(staff, meeting.created_by)
  const completed = meeting.meeting_status === 'completed'
  // A cancellation (who, when, why) is told once, in the outcome block.
  const hasMore =
    (completed && meeting.attendees.length > 0) ||
    (meeting.meeting_status === 'scheduled' && meeting.reminder) ||
    meeting.tasks.length > 0 ||
    meeting.followup_id ||
    meeting.next_meeting_id ||
    meeting.meeting_status === 'cancelled'
  const name = meeting.contact_name ?? 'Unknown contact'
  const logs = [...(meeting.logs ?? [])].reverse()
  const hasShortcuts = Boolean(meeting.meeting_link || meeting.contact_phone || meeting.contact_email || meeting.lead_id)

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-2xl space-y-2.5 p-3 pb-6 sm:p-4">
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 shadow-[var(--shadow-sm)]">
          <div className="flex items-center gap-3">
            <Avatar name={name} size={46} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[17px] font-semibold leading-tight text-[var(--text-h)]">{name}</h1>
              <p className="font-mono-num text-[13px] text-[var(--text-muted)]">{meeting.contact_phone ?? 'No phone'}</p>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => navigate(`/meetings/${meeting.id}/edit`)}
                aria-label="Edit meeting details"
                title="Edit"
                className="flex h-9 w-9 shrink-0 items-center justify-center self-start rounded-full border border-[var(--border)] text-[var(--text-h)] hover:bg-[var(--surface-hover)]"
              >
                <Pencil size={15} />
              </button>
            )}
          </div>

          <div className={`mt-2.5 flex items-center gap-2.5 rounded-xl px-3 py-2.5 ${overdue ? 'bg-[var(--error-bg)] text-[var(--error)]' : 'bg-[var(--accent-bg)] text-[var(--accent-strong)]'}`}>
            <CalendarClock size={18} className="shrink-0" />
            <p className="text-[14.5px] font-bold tabular-nums">{formatMeetingWhen(meeting.meeting_time)}</p>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {overdue ? (
              <Badge tone="error">Overdue</Badge>
            ) : isRescheduled(meeting) ? null : (
              <Badge tone={MEETING_STATUS_TONE[meeting.meeting_status]}>{MEETING_STATUS_LABEL[meeting.meeting_status]}</Badge>
            )}
            {isRescheduled(meeting) && <Badge tone="warning">Rescheduled</Badge>}
            <RaisedBadge raised={meeting.raised} />
          </div>

          {hasShortcuts && (
            <div className="mt-2.5 flex border-t border-[var(--border)] pt-2.5">
              {meeting.meeting_link && <Shortcut icon={Video} label="Join" href={meeting.meeting_link} external />}
              {meeting.contact_phone && <Shortcut icon={Phone} label="Call" href={telHref(meeting.contact_phone)} />}
              {meeting.contact_email && <Shortcut icon={Mail} label="Email" href={`mailto:${meeting.contact_email}`} />}
              {meeting.lead_id && <Shortcut icon={UserRound} label="Contact" to={`/contacts/${meeting.lead_id}`} />}
            </div>
          )}

          {Object.values(can).some(Boolean) && <MeetingActions meeting={meeting} can={can} />}
          {meeting.meeting_status === 'scheduled' && (
            <div className="mt-2 empty:hidden">
              <RaisePriorityButton
                labelled
                entityType="meeting"
                entityId={meeting.id}
                itemTitle={`Meeting with ${meeting.contact_name ?? 'a contact'}`}
                assigneeId={meeting.assign_to_staff_id}
                assigneeName={assignee}
                createdBy={meeting.created_by}
                raised={meeting.raised}
                overdue={overdue}
              />
            </div>
          )}
        </section>

          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <Fact icon={User} color="#4f46e5" label="Assigned to">
              {assignee}
            </Fact>
            <Fact icon={UserPlus} color="#db2777" label="Created by">
              {createdBy}
            </Fact>
            <Fact icon={Tag} color="#c97a1a" label="Type">
              {capitalize(meeting.meeting_type)}
            </Fact>
            <Fact icon={Clock} color="#2563eb" label="Length">
              {meeting.duration_minutes ?? 30} min
            </Fact>
            <Fact icon={IndianRupee} color="#1fa971" label="Pricing">
              <span className="tabular-nums">₹{(meeting.pricing ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}</span>
            </Fact>
            <Fact icon={Globe} color="#0d9488" label="Source">
              {meeting.source === 'booking' ? 'Booked online' : 'Added manually'}
            </Fact>
            {meeting.contact_email && (
              <Fact icon={Mail} color="#7c63e0" label="Email" wide>
                <span className="break-all">{meeting.contact_email}</span>
              </Fact>
            )}
            {!meeting.meeting_link && (
              <Fact icon={Video} color="#8a8371" label="Join link" wide>
                Not added
              </Fact>
            )}
          </dl>

          <Panel title={completed ? 'Discussion' : 'Notes'}>
            <p className={`mt-1 whitespace-pre-wrap text-[13.5px] ${meeting.meeting_summary ? 'text-[var(--text)]' : 'text-[var(--text-muted)]'}`}>
              {meeting.meeting_summary || (completed ? 'No discussion was recorded.' : 'No notes added.')}
            </p>
            {meeting.customer_overview && (
              <div className="mt-2 border-t border-[var(--border)] pt-2">
                <p className="text-[11.5px] text-[var(--text-muted)]">Customer overview</p>
                <p className="whitespace-pre-wrap text-[13.5px] text-[var(--text)]">{meeting.customer_overview}</p>
              </div>
            )}
          </Panel>

          {meeting.meeting_status === 'scheduled' && <PreviousDiscussion meetingId={meeting.id} />}

          {hasMore && (
            <Panel title="Outcome & follow-ups">
              <MeetingDetails meeting={meeting} staff={staff} hideSummary />
            </Panel>
          )}

        <Panel title="History">
          <ol className="mt-2.5">
            {meeting.updated_at && meeting.meeting_status !== 'cancelled' && (
              <Step icon={completed ? Check : Pencil} color={completed ? '#1fa971' : '#8a8371'} title={completed ? 'Completed / last updated' : 'Last updated'} when={formatMeetingWhen(meeting.updated_at)} />
            )}
            {logs.map((log) => {
              const moved = log.kind === 'transferred'
              const by = log.actor_id ? `by ${staffName(staff, log.actor_id)}` : 'by the client'
              return (
                <Step key={log.id} icon={moved ? ArrowRightLeft : CalendarClock} color={moved ? '#4f46e5' : '#c97a1a'} title={moved ? 'Transferred' : 'Rescheduled'} when={`${formatMeetingWhen(log.created_at)} · ${by}`}>
                  {moved ? (
                    <>
                      <Change from={staffName(staff, log.from_staff_id ?? null)} to={staffName(staff, log.to_staff_id ?? null)} />
                      {log.remark && <p className="mt-1 whitespace-pre-wrap break-words text-[12px] text-[var(--text-muted)]">Reason: {log.remark}</p>}
                    </>
                  ) : (
                    (log.from_time || log.to_time) && <Change from={log.from_time ? formatMeetingWhen(log.from_time) : null} to={log.to_time ? formatMeetingWhen(log.to_time) : null} />
                  )}
                </Step>
              )
            })}
            <Step icon={CalendarPlus} color="#7c63e0" title={`Meeting #${meeting.id} created`} when={meeting.created_at ? formatMeetingWhen(meeting.created_at) : '—'} />
          </ol>
        </Panel>

        {isAdmin && !keptBooking && (
          <Button variant="secondary" className="h-11 w-full justify-center gap-1.5 text-[var(--error)]" onClick={() => setDeleting(true)}>
            <Trash2 size={15} /> Delete meeting
          </Button>
        )}
        {deleting && <DeleteMeetingDialog meeting={meeting} onClose={() => setDeleting(false)} onDeleted={() => navigate('/meetings', { replace: true })} />}
      </div>
    </div>
  )
}
