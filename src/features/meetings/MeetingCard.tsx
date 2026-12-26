import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Clock, MoreVertical, Pencil, User, Video } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { RaisedBadge, RaisePriorityButton } from '@/components/shared/RaisePriority'
import { useStaffList } from '@/api/queries'
import { useIsAdminOrManager } from '@/store/useAuthStore'
import type { CrmMeeting } from '@/api/crmApi'
import { MeetingActions } from './MeetingActions'
import {
  MEETING_STATUS_LABEL,
  MEETING_STATUS_TONE,
  cancelReasonLabel,
  formatMeetingWhen,
  canEditDetails,
  getMeetingPermissions,
  isOverdue,
  isRescheduled,
  staffName,
} from './meetingUi'

interface MeetingCardProps {
  meeting: CrmMeeting
  userId: string
  isAdmin: boolean
  /** Show the contact's name as the card title (Meetings page); off inside a contact's own tab. */
  showContact?: boolean
  onOpen?: () => void
}

export function MeetingCard({ meeting, userId, isAdmin, showContact = false, onOpen }: MeetingCardProps) {
  const { data: staff = [] } = useStaffList()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const seesAll = useIsAdminOrManager()

  const overdue = isOverdue(meeting)
  const can = getMeetingPermissions(meeting, userId, isAdmin)
  const canEdit = canEditDetails(meeting) && (isAdmin || meeting.created_by === userId || meeting.assign_to_staff_id === userId)

  // Who made it is only worth saying when it isn't the person holding it.
  const creator = meeting.created_by && meeting.created_by !== meeting.assign_to_staff_id ? staffName(staff, meeting.created_by) : null
  // One line only on the card; the meeting's own page has the whole story.
  const note = meeting.meeting_status === 'cancelled' ? `Cancelled: ${cancelReasonLabel(meeting.cancel_reason)}` : meeting.meeting_summary
  const facts = [
    staffName(staff, meeting.assign_to_staff_id),
    creator && `by ${creator}`,
    meeting.meeting_type,
    meeting.duration_minutes ? `${meeting.duration_minutes} min` : null,
    `₹${meeting.pricing.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
  ]
    .filter(Boolean)
    .join(' · ')
  // Raising is the only thing left for someone who may not edit or act on a scheduled meeting.
  const hasMenu = canEdit || Object.values(can).some(Boolean) || (meeting.meeting_status === 'scheduled' && (seesAll || meeting.created_by === userId))

  return (
    <div
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (onOpen && e.key === 'Enter') onOpen()
      }}
      className={`rounded-2xl border bg-[var(--surface)] px-3 py-2.5 shadow-[var(--shadow-sm)] ${overdue ? 'border-[var(--error-border)]' : 'border-[var(--border)]'} ${onOpen ? 'cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          {showContact && <p className="truncate text-[14.5px] font-semibold leading-tight text-[var(--text-h)]">{meeting.contact_name ?? 'Unknown contact'}</p>}
          <p className={`flex items-center gap-1 text-[12.5px] font-medium ${overdue ? 'text-[var(--error)]' : 'text-[var(--text)]'}`}>
            <Clock size={12} className="shrink-0" />
            {formatMeetingWhen(meeting.meeting_time)}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
          {overdue ? (
            <Badge tone="error">Overdue</Badge>
          ) : isRescheduled(meeting) ? (
            <Badge tone="warning">Rescheduled</Badge>
          ) : (
            <Badge tone={MEETING_STATUS_TONE[meeting.meeting_status]}>{MEETING_STATUS_LABEL[meeting.meeting_status]}</Badge>
          )}
          {meeting.source === 'booking' && <Badge tone="info">Online booking</Badge>}
          <RaisedBadge raised={meeting.raised} />
          {hasMenu && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setMenuOpen((open) => !open)
              }}
              onKeyDown={(e) => e.stopPropagation()}
              aria-label="Meeting actions"
              aria-expanded={menuOpen}
              className={`-mr-1.5 flex h-9 w-9 items-center justify-center rounded-full ${menuOpen ? 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'}`}
            >
              <MoreVertical size={18} />
            </button>
          )}
        </div>
      </div>
      <p className="mt-1 flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
        <User size={12} className="shrink-0" />
        <span className="truncate">{facts}</span>
      </p>
      {note && <p className="truncate text-[12px] text-[var(--text-muted)]">{note}</p>}
      {meeting.meeting_link && (
        <a
          href={meeting.meeting_link}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="mt-1.5 inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[12px] font-semibold text-white"
        >
          <Video size={14} />
          Join
        </a>
      )}
      {menuOpen && hasMenu && (
        <div className="mt-2 flex flex-wrap items-stretch gap-1.5 border-t border-[var(--border)] pt-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
          {canEdit && (
            <button type="button" onClick={() => navigate(`/meetings/${meeting.id}/edit`)} title="Edit link, pricing, notes and reminder" className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--surface-hover)] py-1.5 text-[11px] font-semibold text-[var(--text-h)]">
              <Pencil size={16} />
              Edit
            </button>
          )}
          <MeetingActions meeting={meeting} can={can} compact />
          {meeting.meeting_status === 'scheduled' && (
            <RaisePriorityButton
              entityType="meeting"
              entityId={meeting.id}
              itemTitle={`Meeting with ${meeting.contact_name ?? 'a contact'}`}
              assigneeId={meeting.assign_to_staff_id}
              assigneeName={staffName(staff, meeting.assign_to_staff_id)}
              createdBy={meeting.created_by}
              raised={meeting.raised}
              overdue={overdue}
              labelled
              className="basis-full rounded-xl"
            />
          )}
        </div>
      )}
    </div>
  )
}
