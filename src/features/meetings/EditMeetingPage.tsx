import { useNavigate, useParams } from 'react-router-dom'
import { CalendarClock } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { useMeeting } from '@/api/queries'
import { canGoBack } from '@/lib/history'
import { useAuthStore } from '@/store/useAuthStore'
import { MeetingEditForm } from './MeetingEditForm'
import { canEditDetails, formatMeetingWhen } from './meetingUi'

export function EditMeetingPage() {
  const { meetingId } = useParams()
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { data: meeting, isLoading, error } = useMeeting(meetingId)

  if (isLoading) return <PageLoader />

  // Back to wherever Edit was tapped; a directly opened address goes to the meeting.
  const done = () => (canGoBack() ? navigate(-1) : navigate(`/meetings/${meetingId}`, { replace: true }))
  const allowed = meeting && canEditDetails(meeting) && (isAdmin || meeting.created_by === userId || meeting.assign_to_staff_id === userId)

  if (!meeting || !allowed) {
    return (
      <p className="p-6 text-center text-[13px] text-[var(--text-muted)]">
        {meeting ? 'This meeting can no longer be edited by you.' : error instanceof Error ? error.message : 'Could not open this meeting.'}
      </p>
    )
  }

  const name = meeting.contact_name ?? 'Unknown contact'

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)]">
      <div className="mx-auto w-full max-w-2xl space-y-2.5 p-3 pb-6 sm:p-4">
        <section className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <Avatar name={name} size={44} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold text-[var(--text-h)]">{name}</p>
            <p className="flex items-center gap-1 text-[12.5px] font-medium text-[var(--accent-strong)]">
              <CalendarClock size={13} className="shrink-0" />
              {formatMeetingWhen(meeting.meeting_time)}
            </p>
          </div>
        </section>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <MeetingEditForm key={meeting.id} meeting={meeting} onDone={done} />
        </section>
      </div>
    </div>
  )
}
