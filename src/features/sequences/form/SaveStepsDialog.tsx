import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { fetchSequence } from '@/api/sequencesApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

/**
 * Before changed steps replace the old ones: who is part-way through, counted now. They get the new messages, so
 * their number has to be typed.
 */
export function SaveStepsDialog({ sequenceId, busy, onConfirm, onClose }: { sequenceId: string; busy: boolean; onConfirm: () => void; onClose: () => void }) {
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

  return (
    <ConfirmDialog
      title="Save the changed steps?"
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
            Couldn't check who is in the sequence, so the steps can't be saved here: {errorText(now.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : waiting === 0 ? (
        <p>Nobody is part-way through it right now. The report counts by step number, so results already there stay under the old numbers.</p>
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">
              {waiting.toLocaleString()} contact{waiting === 1 ? ' is' : 's are'} part-way through it.
            </span>{' '}
            {now.data!.status === 'paused' ? 'When it is resumed, they' : 'They'} get the new messages from the step number they have reached.
          </p>
          <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-[var(--text-muted)]">
            <li>Adding, removing or moving steps changes which message comes next. Someone could get a message twice, or miss one.</li>
            <li>A changed wait doesn't move a message that is already timed.</li>
            <li>Anyone past the last step simply finishes.</li>
            <li>The report counts by step number, so earlier results stay under the old numbers.</li>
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
