import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Field, Textarea } from '@/components/ui/Input'
import { useToast } from '@/components/ui/useToast'
import { deleteMeeting, type CancelReason, type CrmMeeting } from '@/api/crmApi'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { CANCEL_REASON_OPTIONS, SELECT_CLASS, formatMeetingWhen } from './meetingUi'

/** "Are you sure?" before deleting a meeting. A still-scheduled online booking also asks why: it is cancelled first. */
export function DeleteMeetingDialog({ meeting, onClose, onDeleted }: { meeting: CrmMeeting; onClose: () => void; onDeleted: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [reason, setReason] = useState<CancelReason | ''>('')
  const [remark, setRemark] = useState('')
  const cancelsFirst = Boolean(meeting.booking_id) && meeting.meeting_status === 'scheduled'

  const remove = useMutation({
    mutationFn: () => deleteMeeting(meeting.id, cancelsFirst && reason ? { reason, remark: remark.trim() || undefined } : undefined),
    onSuccess: () => {
      show({ title: cancelsFirst ? 'Meeting cancelled and deleted' : 'Meeting deleted', tone: 'success' })
      onDeleted()
      // Dropped, not refreshed: asking the server for a deleted meeting would only fail.
      queryClient.removeQueries({ queryKey: ['meetings', 'one', meeting.id] })
      for (const key of ['meetings', 'tasks', 'my-followups', 'unclaimed-bookings', 'meeting-free-times', 'lead-activity']) void queryClient.invalidateQueries({ queryKey: [key] })
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
  })

  function confirm() {
    if (cancelsFirst && !reason) return show({ title: 'Choose why it is cancelled', tone: 'error' })
    if (cancelsFirst && reason === 'other' && !remark.trim()) return show({ title: 'Add a remark for “Other”', tone: 'error' })
    remove.mutate()
  }

  return (
    <ConfirmDialog title="Delete this meeting?" confirmLabel="Delete meeting" busy={remove.isPending} onConfirm={confirm} onClose={onClose}>
      <p>
        The meeting with {meeting.contact_name ?? 'this contact'} on {formatMeetingWhen(meeting.meeting_time)} will be permanently removed. This can't be undone.
      </p>
      {cancelsFirst && (
        <div className="mt-3 space-y-3">
          <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px]">
            This meeting was booked online, so it is cancelled first: the calendar invite and meeting link are removed and the client is told it's cancelled.
          </p>
          <Field label="Why is it cancelled? *">
            <select value={reason} onChange={(e) => setReason(e.target.value as CancelReason | '')} className={SELECT_CLASS}>
              <option value="">Select a reason</option>
              {CANCEL_REASON_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label={reason === 'other' ? 'Remark *' : 'Remark'} hint={reason === 'other' ? 'Required when the reason is Other.' : 'Optional'}>
            <Textarea rows={2} value={remark} onChange={(e) => setRemark(e.target.value)} />
          </Field>
        </div>
      )}
    </ConfirmDialog>
  )
}
