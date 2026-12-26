import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRightLeft, CalendarClock, Check, X } from 'lucide-react'
import { useToast } from '@/components/ui/useToast'
import { useCancelMeeting } from '@/api/queries'
import type { CrmMeeting } from '@/api/crmApi'
import type { MeetingPermissions } from './meetingUi'
import { CancelMeetingDialog } from './CancelMeetingDialog'

interface MeetingActionsProps {
  meeting: CrmMeeting
  can: MeetingPermissions
  /** The buttons sit straight in the parent's row (the menu on a list card). */
  compact?: boolean
}

export function MeetingActions({ meeting, can, compact = false }: MeetingActionsProps) {
  const [cancelling, setCancelling] = useState(false)
  const navigate = useNavigate()
  const { show } = useToast()
  const cancel = useCancelMeeting()

  const close = () => setCancelling(false)
  const outcome = (success: string, failure: string) => ({
    onSuccess: () => {
      show({ title: success, tone: 'success' as const })
      close()
    },
    onError: (err: unknown) => show({ title: err instanceof Error ? err.message : failure, tone: 'error' as const }),
  })

  if (!Object.values(can).some(Boolean)) return null

  return (
    // Dialogs render in a portal but React events still bubble to the card, so stop them here.
    <div className={compact ? 'contents' : 'mt-2 flex flex-wrap gap-1.5'} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {[
        { kind: 'complete' as const, label: 'Complete', icon: Check, tone: 'bg-[var(--success-bg)] text-[var(--success)]' },
        { kind: 'reschedule' as const, label: 'Reschedule', icon: CalendarClock, tone: 'bg-[var(--accent-bg)] text-[var(--accent-strong)]' },
        { kind: 'transfer' as const, label: 'Transfer', icon: ArrowRightLeft, tone: 'bg-[var(--surface-hover)] text-[var(--text-h)]' },
        { kind: 'cancel' as const, label: 'Cancel', icon: X, tone: 'bg-[var(--error-bg)] text-[var(--error)]' },
      ]
        .filter((a) => can[a.kind])
        .map(({ kind, label, icon: Icon, tone }) => (
          <button
            key={kind}
            type="button"
            onClick={() => (kind === 'cancel' ? setCancelling(true) : navigate(`/meetings/${meeting.id}/${kind}`))}
            aria-label={label}
            title={label}
            className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[11px] font-semibold ${tone}`}
          >
            <Icon size={16} />
            {label}
          </button>
        ))}

      <CancelMeetingDialog
        open={cancelling}
        onClose={close}
        isSaving={cancel.isPending}
        onSubmit={(input) => cancel.mutate({ id: meeting.id, input }, outcome('Meeting cancelled', 'Failed to cancel meeting'))}
      />
    </div>
  )
}
