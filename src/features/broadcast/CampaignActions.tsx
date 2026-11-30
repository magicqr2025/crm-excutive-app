import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deleteCampaign, fetchCampaign, previewAudience, retryCampaign, type Campaign } from '@/api/broadcastsApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { messageText } from './broadcastUi'

const refreshAll = (queryClient: ReturnType<typeof useQueryClient>) =>
  Promise.all(['broadcasts', 'broadcast'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))

/**
 * Before anything is sent again: how many people will get it, read at this moment. A retry either re-sends to the
 * failed ones, or, when nothing was ever sent, picks the audience afresh.
 */
export function RetryDialog({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  // Never a cached copy: what is confirmed must be what is true now.
  const count = useQuery({
    queryKey: ['broadcast-retry-count', campaign.id],
    queryFn: async () => {
      const report = await fetchCampaign(campaign.id)
      if (report.recipients.length === 0) return { fresh: true, people: (await previewAudience(report.botId, report.config)).recipients }
      return { fresh: false, people: report.recipients.filter((r) => r.status === 'failed').length }
    },
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = count.isFetchedAfterMount && !count.isError && count.data !== undefined
  const people = ready ? count.data!.people : 0
  const confirmed = ready && people > 0 && typed.trim() === String(people)

  const retry = useMutation({
    mutationFn: () => retryCampaign(campaign.id),
    onSuccess: () => show({ title: 'Sending again', tone: 'success' }),
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: async () => {
      await refreshAll(queryClient)
      onClose()
    },
  })

  return (
    <ConfirmDialog
      title="Send these messages again?"
      confirmLabel={ready && people > 0 ? `Send to ${people}` : 'Send'}
      busy={retry.isPending}
      onConfirm={() => {
        if (!confirmed) return show({ title: ready && people > 0 ? `Type ${people} to confirm` : 'There is nothing to send yet', tone: 'error' })
        retry.mutate()
      }}
      onClose={onClose}
    >
      {!ready ? (
        count.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't count the recipients, so nothing can be sent: {errorText(count.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : people === 0 ? (
        <p>{count.data!.fresh ? 'No contacts match this campaign now, so there is nobody to send to.' : 'No messages are marked as failed any more.'}</p>
      ) : (
        <div className="space-y-3">
          <p>
            <span className="font-semibold">{people.toLocaleString()} real WhatsApp message{people === 1 ? '' : 's'}</span> will be sent now ({messageText(campaign)}). This can't be stopped once it starts, and WhatsApp may charge for it.
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">
            {count.data!.fresh
              ? 'Nothing was sent before, so the recipients are chosen again when it sends. The number can differ slightly if contacts change.'
              : 'Only the people whose message failed. Anyone who has since replied STOP is skipped.'}
          </p>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-medium text-[var(--text-h)]">Type {people} to confirm</span>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" className="h-11" />
          </label>
        </div>
      )}
    </ConfirmDialog>
  )
}

export function DeleteCampaignDialog({ campaign, onClose, onDeleted }: { campaign: Campaign; onClose: () => void; onDeleted?: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const remove = useMutation({
    mutationFn: () => deleteCampaign(campaign.id),
    onSuccess: () => {
      show({ title: 'Campaign deleted', tone: 'success' })
      onDeleted?.()
      queryClient.removeQueries({ queryKey: ['broadcast', campaign.id] })
    },
    onError: (e) => show({ title: errorText(e), tone: 'error' }),
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: ['broadcasts'] })
      onClose()
    },
  })

  return (
    <ConfirmDialog title="Delete this campaign?" confirmLabel="Delete campaign" busy={remove.isPending} onConfirm={() => remove.mutate()} onClose={onClose}>
      <p>
        <span className="break-words font-semibold">{campaign.name}</span> and its report will be deleted. This can't be undone.
      </p>
      <p className="mt-2">{campaign.status === 'scheduled' ? 'It is scheduled, so deleting it also means it will not be sent.' : 'Messages already sent are not recalled; they stay in the chats.'}</p>
    </ConfirmDialog>
  )
}
