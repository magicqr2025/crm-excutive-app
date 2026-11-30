import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createCampaign, previewAudience, updateCampaign } from '@/api/broadcastsApi'
import { Input } from '@/components/ui/Input'
import { PageLoader } from '@/components/ui/Spinner'
import { useToast } from '@/components/ui/useToast'
import { ConfirmDialog } from '@/features/leadSetup/setupParts'
import { errorText } from '@/features/team/teamUtils'
import { ApiError } from '@/lib/apiClient'
import { audienceConfig, MAX_RECIPIENTS, reachesEveryone, type CampaignConfig } from './campaignDraft'

export interface PendingCampaign {
  /** Set when editing a scheduled campaign. */
  campaignId?: string
  botId: string
  botName: string
  name: string
  config: CampaignConfig
  at: Date | null
  messageName: string
}

/**
 * The last step before anything is sent: the number of people, counted again right now, shown with the message and
 * the time, and typed back to confirm.
 */
export function ConfirmSendDialog({ pending, onClose, onSaved }: { pending: PendingCampaign; onClose: () => void; onSaved: () => void }) {
  const { show } = useToast()
  const queryClient = useQueryClient()
  const [typed, setTyped] = useState('')
  /** The request may have reached the server: sending again could message everyone twice. */
  const [unsure, setUnsure] = useState(false)

  const count = useQuery({
    queryKey: ['broadcast-confirm-count', pending.botId, audienceConfig(pending.config)],
    queryFn: () => previewAudience(pending.botId, audienceConfig(pending.config)),
    refetchOnMount: 'always',
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: false,
  })
  const ready = count.isFetchedAfterMount && !count.isError && count.data !== undefined
  const people = ready ? count.data!.recipients : 0
  const sendable = people > 0 && people <= MAX_RECIPIENTS
  const later = pending.at !== null

  const save = useMutation({
    mutationFn: () => {
      const input = { name: pending.name, config: pending.config, scheduledAt: pending.at?.toISOString() }
      return pending.campaignId ? updateCampaign(pending.campaignId, input) : createCampaign(pending.botId, input)
    },
    onSuccess: async () => {
      show({ title: later ? 'Campaign scheduled' : 'Campaign is sending', tone: 'success' })
      await queryClient.invalidateQueries({ queryKey: ['broadcasts'] })
      queryClient.removeQueries({ queryKey: ['broadcast'] })
      onSaved()
    },
    onError: (e) => {
      // A clear refusal (4xx) means nothing happened. Anything else leaves it unknown.
      // The server's own 503 is only about scheduling being off.
      const refused = e instanceof ApiError && ((e.status >= 400 && e.status < 500) || (later && e.status === 503))
      if (refused) show({ title: errorText(e), tone: 'error' })
      else setUnsure(true)
      void queryClient.invalidateQueries({ queryKey: ['broadcasts'] })
    },
  })

  const label = later ? `Schedule for ${people.toLocaleString()}` : `Send to ${people.toLocaleString()}`

  return (
    <ConfirmDialog
      title={unsure ? 'Check before trying again' : later ? 'Schedule this campaign?' : 'Send this campaign now?'}
      confirmLabel={unsure ? 'Go to campaigns' : ready && sendable ? label : later ? 'Schedule' : 'Send'}
      busy={save.isPending}
      onConfirm={() => {
        if (unsure) return onSaved()
        if (!ready || !sendable) return show({ title: 'There is nothing that can be sent yet', tone: 'error' })
        if (typed.trim() !== String(people)) return show({ title: `Type ${people} to confirm`, tone: 'error' })
        save.mutate()
      }}
      onClose={unsure ? onSaved : onClose}
    >
      {unsure ? (
        <p role="alert">
          The server didn't answer clearly, so the campaign <span className="font-semibold">may already have been saved or be sending</span>. Look for it in the campaign list before sending again.
        </p>
      ) : !ready ? (
        count.isError ? (
          <p role="alert" className="text-[var(--error)]">
            Couldn't count the recipients, so nothing can be sent: {errorText(count.error)}
          </p>
        ) : (
          <PageLoader />
        )
      ) : !sendable ? (
        <p>{people === 0 ? 'No contacts match these settings.' : `${people.toLocaleString()} contacts match. A campaign can reach at most ${MAX_RECIPIENTS.toLocaleString()}.`}</p>
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl bg-[var(--accent-bg)] px-4 py-3 text-center">
            <p className="text-[30px] font-semibold leading-none tabular-nums text-[var(--text-h)]">{people.toLocaleString()}</p>
            <p className="mt-1 text-[13px]">real contact{people === 1 ? '' : 's'}{later ? ' right now' : ' will be messaged'}</p>
          </div>
          <dl className="grid grid-cols-[84px_minmax(0,1fr)] gap-x-3 gap-y-1 text-[13px]">
            {[
              ['Campaign', pending.name],
              ['From', pending.botName],
              ['Message', pending.messageName],
              ['Who', pending.config.audienceType === 'session' ? `Active chats (${pending.config.sessionWindowHours} hours)` : 'Any contact'],
              ['Labels', [pending.config.includeLabelIds && `with ${pending.config.includeLabelIds}`, pending.config.excludeLabelIds && `without ${pending.config.excludeLabelIds}`].filter(Boolean).join(', ') || 'No label filter'],
              ['When', pending.at ? pending.at.toLocaleString() : 'Right now'],
            ].map(([term, value]) => (
              <div key={term} className="contents">
                <dt className="text-[var(--text-muted)]">{term}</dt>
                <dd className="min-w-0 break-words text-[var(--text-h)]">{value}</dd>
              </div>
            ))}
          </dl>
          {reachesEveryone(pending.config) && <p className="rounded-lg bg-[var(--error-bg)] px-3 py-2 text-[12.5px] font-medium text-[var(--error)]">No filter is set: this goes to every contact that can be messaged.</p>}
          <p className="text-[12.5px] text-[var(--text-muted)]">
            {later ? 'Who matches is checked again when it sends, so the number can change.' : "Sending starts at once and can't be stopped or taken back. WhatsApp may charge for these messages."}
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
