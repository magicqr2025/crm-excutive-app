import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteSequence, fetchActiveRuleCount, fetchSequence, pauseSequence, resumeSequence, type Sequence } from '@/api/sequencesApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'

const people = (n: number) => `${n.toLocaleString()} contact${n === 1 ? '' : 's'}`

/** Pause, resume or delete; every one asks first. */
function useSequenceAction(send: () => Promise<unknown>, done: string, after: () => void | Promise<void>) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    onSuccess: async () => {
      show({ title: done, tone: 'success' })
      await after()
    },
    onError: async (e) => {
      show({ title: errorText(e), tone: 'error' })
      // It may have happened anyway: show what is true now.
      await Promise.all(['sequences', 'sequence'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
    },
  })
}

function useRefresh() {
  const queryClient = useQueryClient()
  return () => Promise.all(['sequences', 'sequence'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
}

export function PauseDialog({ sequence, onClose }: { sequence: Sequence; onClose: () => void }) {
  const refresh = useRefresh()
  const pause = useSequenceAction(
    () => pauseSequence(sequence.id),
    'Sequence paused',
    async () => {
      await refresh()
      onClose()
    },
  )
  return (
    <ConfirmDialog title="Pause this sequence?" confirmLabel="Pause" busy={pause.isPending} onConfirm={() => pause.mutate()} onClose={onClose}>
      <p>
        No more messages are sent from <span className="font-semibold">{sequence.name}</span> until you resume it. Contacts keep their place, and nobody new joins while it is paused.
      </p>
    </ConfirmDialog>
  )
}

/**
 * Resuming sends real messages, so what it would affect is read at this moment: who is still in it, and which rules
 * will start adding people again. With contacts waiting, their number has to be typed.
 */
export function ResumeDialog({ sequence, onClose }: { sequence: Sequence; onClose: () => void }) {
  const { show } = useToast()
  const refresh = useRefresh()
  const [typed, setTyped] = useState('')
  const now = useQuery({
    queryKey: ['sequence-resume-check', sequence.id],
    queryFn: async () => {
      const [fresh, rules] = await Promise.all([fetchSequence(sequence.id), fetchActiveRuleCount(sequence.id)])
      return { waiting: fresh.counts.active, rules }
    },
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = now.isFetchedAfterMount && !now.isError && now.data !== undefined
  const waiting = ready ? now.data!.waiting : 0
  const resume = useSequenceAction(
    () => resumeSequence(sequence.id),
    'Sequence resumed',
    async () => {
      await refresh()
      onClose()
    },
  )

  return (
    <ConfirmDialog
      title="Resume this sequence?"
      confirmLabel="Resume"
      busy={resume.isPending}
      onConfirm={() => {
        if (!ready) return show({ title: 'Wait until it has been checked', tone: 'error' })
        if (waiting > 0 && typed.trim() !== String(waiting)) return show({ title: `Type ${waiting} to confirm`, tone: 'error' })
        resume.mutate()
      }}
      onClose={onClose}
    >
      {!ready ? (
        now.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check what resuming would send, so it can't be resumed here: {errorText(now.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : (
        <div className="space-y-3">
          {waiting > 0 ? (
            <p>
              <span className="font-semibold">{people(waiting)}</span> {waiting === 1 ? 'is' : 'are'} still in it. Messages that fell due while it was paused <span className="font-semibold">start going out within minutes</span>. The rest follow at their times. WhatsApp
              may charge for them. A text or image is skipped if the contact's 24-hour window has closed.
            </p>
          ) : (
            <p>Nobody is waiting in it right now.</p>
          )}
          {now.data!.rules > 0 && (
            <p className="rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[12.5px]">
              {now.data!.rules} automatic rule{now.data!.rules === 1 ? ' is' : 's are'} on. {now.data!.rules === 1 ? 'It' : 'They'} will start adding contacts again, and those contacts get these messages too.
            </p>
          )}
          {waiting > 0 && (
            <label className="block">
              <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {waiting} to confirm</span>
              <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
            </label>
          )}
        </div>
      )}
    </ConfirmDialog>
  )
}

export function DeleteSequenceDialog({ sequence, onClose, onDeleted }: { sequence: Sequence; onClose: () => void; onDeleted: () => void }) {
  const queryClient = useQueryClient()
  const remove = useSequenceAction(
    () => deleteSequence(sequence.id),
    'Sequence deleted',
    () => {
      // Leave first, so this page doesn't re-read a sequence that is gone.
      onDeleted()
      void queryClient.invalidateQueries({ queryKey: ['sequences'] })
    },
  )
  return (
    <ConfirmDialog title="Delete this sequence?" confirmLabel="Delete" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={onClose}>
      <p>
        Delete <span className="font-semibold">{sequence.name}</span>?{' '}
        {sequence.counts.active > 0 ? `${people(sequence.counts.active)} still in it will stop receiving its messages. ` : ''}
        Its report and rules go with it. Messages already sent stay sent. This can't be undone.
      </p>
    </ConfirmDialog>
  )
}
