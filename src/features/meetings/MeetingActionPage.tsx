import { useNavigate, useParams } from 'react-router-dom'
import { CalendarClock, User } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { useCompleteMeeting, useMeeting, useRescheduleMeeting, useStaffList, useTransferMeeting } from '@/api/queries'
import { canGoBack } from '@/lib/history'
import { useAuthStore } from '@/store/useAuthStore'
import { CompleteMeetingForm } from './CompleteMeetingDialog'
import { RescheduleMeetingForm } from './RescheduleMeetingDialog'
import { TransferMeetingForm } from './TransferMeetingDialog'
import { formatMeetingWhen, getMeetingPermissions, staffName } from './meetingUi'

/** Completing, rescheduling or transferring a meeting, each on its own page. */
export function MeetingActionPage({ kind }: { kind: 'complete' | 'reschedule' | 'transfer' }) {
  const { meetingId } = useParams()
  const navigate = useNavigate()
  const { show } = useToast()
  const userId = useAuthStore((s) => s.user?.id ?? '')
  const isAdmin = useAuthStore((s) => s.isAdmin)
  const { data: staff = [] } = useStaffList()
  const { data: meeting, isLoading, error } = useMeeting(meetingId)
  const complete = useCompleteMeeting()
  const reschedule = useRescheduleMeeting()
  const transfer = useTransferMeeting()

  if (isLoading) return <PageLoader />

  const allowed = meeting && getMeetingPermissions(meeting, userId, isAdmin)[kind]
  if (!meeting || !allowed) {
    return (
      <p className="p-6 text-center text-[13px] text-[var(--text-muted)]">
        {meeting ? `You can no longer ${kind} this meeting.` : error instanceof Error ? error.message : 'Could not open this meeting.'}
      </p>
    )
  }

  // Back to wherever the button was tapped; a directly opened address goes to the meeting.
  const outcome = (success: string, failure: string) => ({
    onSuccess: () => {
      show({ title: success, tone: 'success' as const })
      if (canGoBack()) navigate(-1)
      else navigate(`/meetings/${meeting.id}`, { replace: true })
    },
    onError: (err: unknown) => show({ title: err instanceof Error ? err.message : failure, tone: 'error' as const }),
  })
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
            <p className="flex items-center gap-1 text-[12px] text-[var(--text-muted)]">
              <User size={12} className="shrink-0" />
              <span className="truncate">{staffName(staff, meeting.assign_to_staff_id ?? meeting.created_by)}</span>
            </p>
          </div>
        </section>
        <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          {kind === 'complete' && (
            <CompleteMeetingForm
              key={meeting.id}
              meeting={meeting}
              staff={staff}
              isSaving={complete.isPending}
              onSubmit={(input) => complete.mutate({ id: meeting.id, input }, outcome('Meeting completed', 'Failed to complete meeting'))}
            />
          )}
          {kind === 'reschedule' && (
            <RescheduleMeetingForm
              key={meeting.id}
              currentTime={meeting.meeting_time}
              isSaving={reschedule.isPending}
              onSubmit={(meetingTime) => reschedule.mutate({ id: meeting.id, meetingTime }, outcome('Meeting rescheduled', 'Failed to reschedule meeting'))}
            />
          )}
          {kind === 'transfer' && (
            <TransferMeetingForm
              key={meeting.id}
              staff={staff}
              currentAssigneeId={meeting.assign_to_staff_id ?? meeting.created_by}
              isSaving={transfer.isPending}
              onSubmit={(input) => transfer.mutate({ id: meeting.id, input }, outcome('Meeting transferred', 'Failed to transfer meeting'))}
            />
          )}
        </section>
      </div>
    </div>
  )
}
