import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchEmailBatch, retryFailedEmails, type EmailBatch } from '@/api/crmApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { canRetryBatch } from './emailUi'

/** Before failed emails are sent again: how many there are, read now, typed back to confirm. */
export function RetryEmailsDialog({ batch, onClose }: { batch: EmailBatch; onClose: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  // Never a cached copy: what is confirmed must be what is true now.
  const now = useQuery({
    queryKey: ['email-retry-count', batch.id],
    queryFn: () => fetchEmailBatch(batch.id),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = now.isFetchedAfterMount && !now.isError && now.data !== undefined
  const count = ready && canRetryBatch(now.data!) ? now.data!.failed_count : 0

  const retry = useMutation({
    mutationFn: () => retryFailedEmails(batch.id),
    onSuccess: () => show({ title: 'Sending the failed emails again', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: async () => {
      await Promise.all([['email-batches'], ['channel-totals', 'email']].map((queryKey) => queryClient.invalidateQueries({ queryKey })))
      onClose()
    },
  })

  return (
    <ConfirmDialog
      title="Send the failed emails again?"
      confirmLabel={count > 0 ? `Send ${count}` : 'Send'}
      busy={retry.isPending}
      onConfirm={() => {
        if (count === 0) return show({ title: 'There is nothing to send yet', tone: 'error' })
        if (typed.trim() !== String(count)) return show({ title: `Type ${count} to confirm`, tone: 'error' })
        retry.mutate()
      }}
      onClose={onClose}
    >
      {!ready ? (
        now.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't check the failed emails, so nothing can be sent: {errorText(now.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : count === 0 ? (
        <p>There are no failed emails to send now.</p>
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">
              {count.toLocaleString()} real email{count === 1 ? '' : 's'}
            </span>{' '}
            will be sent again ({batch.template_label}). This can't be stopped once it starts.
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">
            Only the ones that failed. Check their reasons first: a wrong address will fail again, and anyone who has asked not to be emailed should not get it.
          </p>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {count} to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
          </label>
        </div>
      )}
    </ConfirmDialog>
  )
}
