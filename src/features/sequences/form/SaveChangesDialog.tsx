import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchSequence } from '@/api/sequencesApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

interface SaveChangesDialogProps {
  sequenceId: string
  stepsChanged: boolean
  stopRulesChanged: boolean
  busy: boolean
  onConfirm: () => void
  onClose: () => void
}

/**
 * Before changes that reach contacts part-way through: how many there are, counted now. New steps are what they get
 * next, and new stop rules can take them out for good, so their number has to be typed.
 */
export function SaveChangesDialog({ sequenceId, stepsChanged, stopRulesChanged, busy, onConfirm, onClose }: SaveChangesDialogProps) {
  const { show } = useToast()
  const [typed, setTyped] = useState('')
  const now = useQuery({
    queryKey: ['sequence-save-check', sequenceId],
    queryFn: () => fetchSequence(sequenceId),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = now.isFetchedAfterMount && !now.isError && now.data !== undefined
  const waiting = ready ? now.data!.counts.active : 0
  const what = stepsChanged && stopRulesChanged ? 'steps and stop rules' : stepsChanged ? 'steps' : 'stop rules'

  return (
    <ConfirmDialog
      title={`Save the changed ${what}?`}
      confirmLabel="Save changes"
      busy={busy}
      onConfirm={() => {
        if (!ready) return show({ title: 'Wait until it has been checked', tone: 'error' })
        if (waiting > 0 && typed.trim() !== String(waiting)) return show({ title: `Type ${waiting} to confirm`, tone: 'error' })
        onConfirm()
      }}
      onClose={onClose}
    >
      {!ready ? (
        now.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check who is in the sequence, so this can't be saved here: {errorText(now.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : waiting === 0 ? (
        <p>Nobody is part-way through it right now.{stepsChanged ? ' The report counts by step number, so results already there stay under the old numbers.' : ' The stop rules apply to whoever joins later.'}</p>
      ) : (
        <div className="space-y-3">
          <p className="font-semibold">
            {waiting.toLocaleString()} contact{waiting === 1 ? ' is' : 's are'} part-way through it.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-[var(--text-muted)]">
            {stopRulesChanged && (
              <li>
                Stop rules are checked just before each contact's next message. Anyone who matches then is <span className="font-semibold text-[var(--text-h)]">taken out and can't join this sequence again</span>. There is no count of who that
                will be.
              </li>
            )}
            {stepsChanged && (
              <>
                <li>They get the new messages from the step number they have reached{now.data!.status === 'paused' ? ', once it is resumed' : ''}.</li>
                <li>Adding, removing or moving steps changes which message comes next. Someone could get a message twice, or miss one.</li>
                <li>A changed wait doesn't move a message that is already timed. Anyone past the last step simply finishes.</li>
                <li>The report counts by step number, so earlier results stay under the old numbers.</li>
              </>
            )}
          </ul>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {waiting} to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
          </label>
        </div>
      )}
    </ConfirmDialog>
  )
}
